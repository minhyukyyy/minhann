import {
  AnalysisCacheEntry,
  ArchiveItem,
  BackupPayload,
  ReviewAttempt,
  SyncOutboxItem,
  SyncTombstone,
} from '../types/hangul';
import {
  buildCanonicalKey,
  mergeDeduplicatedExamples,
  normalizeArchiveItem,
} from './archiveMatch';
import { buildSeedArchiveItems } from './seedData';

export const DB_NAME = 'hangul_ai_private_db';
// Upgraded v2 -> v3: safely deletes legacy 'revisions' store ONLY while preserving all other stores
export const DB_VERSION = 3;
export const LEGACY_STORE_REVISIONS = 'revisions';
const STORE_ARCHIVE = 'archive';
const STORE_HISTORY = 'history';
const STORE_META = 'meta';
const STORE_CACHE = 'analysis_cache';
const STORE_OUTBOX = 'sync_outbox';
const STORE_TOMBSTONES = 'tombstones';
const META_PRE_REPLACE_BACKUP = 'pre_replace_backup_v1';

const DEFAULT_CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

export interface UpgradeableDatabase {
  objectStoreNames: { contains(name: string): boolean };
  createObjectStore(
    name: string,
    options?: IDBObjectStoreParameters
  ): { createIndex(name: string, keyPath: string | string[], options?: IDBIndexParameters): unknown };
  deleteObjectStore(name: string): void;
}

/**
 * Pure, testable IndexedDB schema upgrade logic (v1 -> v2 -> v3):
 * - Ensures all active stores exist without destroying existing data.
 * - Explicitly deletes legacy 'revisions' store ONLY when present.
 * - Preserves 'archive', 'history' (Review History), 'meta', 'analysis_cache', 'sync_outbox', 'tombstones'.
 */
export function applySchemaUpgrade(db: UpgradeableDatabase): { deletedLegacyRevisions: boolean } {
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

  let deletedLegacyRevisions = false;
  if (db.objectStoreNames.contains(LEGACY_STORE_REVISIONS)) {
    db.deleteObjectStore(LEGACY_STORE_REVISIONS);
    deletedLegacyRevisions = true;
  }
  return { deletedLegacyRevisions };
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error ?? new Error('Không thể mở cơ sở dữ liệu trình duyệt.'));
    req.onupgradeneeded = () => {
      applySchemaUpgrade(req.result);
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

    return existing.map(normalizeArchiveItem).sort((a, b) => b.updatedAt - a.updatedAt);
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

// ---------------- BACKUP VALIDATION, SAFE MERGE & PRE-REPLACE SNAPSHOT ----------------
const VALID_CATEGORIES = new Set(['vocabulary', 'grammar', 'sentence', 'phrase', 'comparison']);
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function stripDangerousKeys<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripDangerousKeys(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (DANGEROUS_KEYS.has(k)) continue;
      out[k] = stripDangerousKeys(v);
    }
    return out as T;
  }
  return value;
}

export interface ValidatedBackupResult {
  valid: boolean;
  error?: string;
  payload?: BackupPayload;
  validArchiveCount: number;
  validHistoryCount: number;
  skippedInvalidItems: number;
}

export function validateBackupPayload(raw: unknown): ValidatedBackupResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      valid: false,
      error: 'Tệp sao lưu không phải là đối tượng JSON hợp lệ.',
      validArchiveCount: 0,
      validHistoryCount: 0,
      skippedInvalidItems: 0,
    };
  }
  const obj = stripDangerousKeys(raw as Record<string, unknown>);
  if (obj.app !== 'HANGUL_AI_PRIVATE') {
    return {
      valid: false,
      error: 'Tệp sao lưu sai định dạng minhann (thiếu nhận diện HANGUL_AI_PRIVATE).',
      validArchiveCount: 0,
      validHistoryCount: 0,
      skippedInvalidItems: 0,
    };
  }
  const version = typeof obj.version === 'number' ? obj.version : 1;
  if (!Number.isFinite(version) || version < 1 || version > 5) {
    return {
      valid: false,
      error: `Phiên bản tệp sao lưu (${String(obj.version)}) không được hỗ trợ.`,
      validArchiveCount: 0,
      validHistoryCount: 0,
      skippedInvalidItems: 0,
    };
  }
  if (!Array.isArray(obj.archive)) {
    return {
      valid: false,
      error: 'Tệp sao lưu thiếu danh sách archive hợp lệ.',
      validArchiveCount: 0,
      validHistoryCount: 0,
      skippedInvalidItems: 0,
    };
  }

  const validArchive: ArchiveItem[] = [];
  let skippedInvalidItems = 0;
  for (const rawItem of obj.archive) {
    if (
      rawItem &&
      typeof rawItem === 'object' &&
      typeof (rawItem as ArchiveItem).id === 'string' &&
      (rawItem as ArchiveItem).id.trim().length > 0 &&
      typeof (rawItem as ArchiveItem).korean === 'string' &&
      (rawItem as ArchiveItem).korean.trim().length > 0 &&
      VALID_CATEGORIES.has((rawItem as ArchiveItem).category)
    ) {
      validArchive.push(normalizeArchiveItem(rawItem as ArchiveItem));
    } else {
      skippedInvalidItems += 1;
    }
  }

  const validHistory: ReviewAttempt[] = [];
  if (Array.isArray(obj.history)) {
    for (const h of obj.history) {
      if (
        h &&
        typeof h === 'object' &&
        typeof (h as ReviewAttempt).itemId === 'string' &&
        typeof (h as ReviewAttempt).timestamp === 'number'
      ) {
        validHistory.push(h as ReviewAttempt);
      }
    }
  }

  return {
    valid: true,
    payload: {
      app: 'HANGUL_AI_PRIVATE',
      version: Math.max(3, version),
      schemaVersion: 3,
      exportedAt: typeof obj.exportedAt === 'number' ? obj.exportedAt : Date.now(),
      archive: validArchive,
      history: validHistory,
    },
    validArchiveCount: validArchive.length,
    validHistoryCount: validHistory.length,
    skippedInvalidItems,
  };
}

export async function exportBackupPayload(): Promise<BackupPayload> {
  const db = await openDB();
  const tx = db.transaction([STORE_ARCHIVE, STORE_HISTORY], 'readonly');
  const archive = await requestToPromise<ArchiveItem[]>(tx.objectStore(STORE_ARCHIVE).getAll());
  const history = await requestToPromise<ReviewAttempt[]>(tx.objectStore(STORE_HISTORY).getAll());
  return {
    app: 'HANGUL_AI_PRIVATE',
    version: 3,
    schemaVersion: 3,
    exportedAt: Date.now(),
    archive: archive.map(normalizeArchiveItem),
    history,
  };
}

export async function getPreReplaceBackupSummary(): Promise<{
  createdAt: number;
  archiveCount: number;
  historyCount: number;
} | null> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_META, 'readonly');
    const saved = await requestToPromise<
      { key: string; payload: BackupPayload; createdAt: number } | undefined
    >(tx.objectStore(STORE_META).get(META_PRE_REPLACE_BACKUP));
    if (!saved?.payload) return null;
    return {
      createdAt: saved.createdAt,
      archiveCount: saved.payload.archive.length,
      historyCount: saved.payload.history.length,
    };
  } catch {
    return null;
  }
}

export async function restorePreReplaceBackup(): Promise<ArchiveItem[]> {
  const db = await openDB();
  const metaTx = db.transaction(STORE_META, 'readonly');
  const saved = await requestToPromise<{ key: string; payload: BackupPayload } | undefined>(
    metaTx.objectStore(STORE_META).get(META_PRE_REPLACE_BACKUP)
  );
  if (!saved?.payload) {
    throw new Error('Không tìm thấy bản sao lưu dự phòng trước khi thay thế.');
  }
  const tx = db.transaction([STORE_ARCHIVE, STORE_META], 'readwrite');
  const archStore = tx.objectStore(STORE_ARCHIVE);
  archStore.clear();
  for (const item of saved.payload.archive) {
    archStore.put(normalizeArchiveItem(item));
  }
  tx.objectStore(STORE_META).put({ key: 'seeded_v1', value: true });
  await waitTx(tx);
  return saved.payload.archive.map(normalizeArchiveItem).sort((a, b) => b.updatedAt - a.updatedAt);
}

/**
 * Pure safe-merge algorithm for backup imports:
 * - Matches by id first, then by category + canonicalKey + senseId (prevents duplicates!)
 * - Keeps newer updatedAt, merges & deduplicates examples, preserves SRS/notes/personal fields
 */
export function mergeBackupArchiveItems(
  existingItems: ArchiveItem[],
  incomingItems: ArchiveItem[]
): { merged: ArchiveItem[]; addedCount: number; updatedCount: number; skippedCount: number } {
  const byId = new Map<string, ArchiveItem>();
  const byLogicalKey = new Map<string, string>(); // logicalKey -> itemId

  const logicalKeyOf = (it: ArchiveItem) =>
    `${it.category}|${buildCanonicalKey(it.category, it.dictionaryForm || it.korean)}|${it.senseId ?? ''}`;

  for (const raw of existingItems) {
    const it = normalizeArchiveItem(raw);
    byId.set(it.id, it);
    byLogicalKey.set(logicalKeyOf(it), it.id);
  }

  let addedCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;

  for (const rawIn of incomingItems) {
    const inc = normalizeArchiveItem(rawIn);
    const matchId = byId.has(inc.id) ? inc.id : byLogicalKey.get(logicalKeyOf(inc));
    if (!matchId) {
      byId.set(inc.id, inc);
      byLogicalKey.set(logicalKeyOf(inc), inc.id);
      addedCount += 1;
      continue;
    }

    const cur = byId.get(matchId)!;
    const mergedExamples = mergeDeduplicatedExamples(cur.examples || [], inc.examples || []);
    const examplesChanged = mergedExamples.length > (cur.examples || []).length;

    if ((inc.updatedAt || 0) > (cur.updatedAt || 0)) {
      byId.set(matchId, {
        ...inc,
        id: cur.id,
        createdAt: Math.min(cur.createdAt || inc.createdAt, inc.createdAt || cur.createdAt),
        examples: mergedExamples,
        notes: inc.notes || cur.notes,
        srs:
          (inc.srs?.totalReviews ?? 0) >= (cur.srs?.totalReviews ?? 0) ? inc.srs : cur.srs,
      });
      updatedCount += 1;
    } else if (examplesChanged) {
      byId.set(matchId, {
        ...cur,
        examples: mergedExamples,
        updatedAt: Math.max(cur.updatedAt, Date.now()),
      });
      updatedCount += 1;
    } else {
      skippedCount += 1;
    }
  }

  const merged = Array.from(byId.values()).sort((a, b) => b.updatedAt - a.updatedAt);
  return { merged, addedCount, updatedCount, skippedCount };
}

export async function importBackupPayload(
  rawPayload: unknown,
  mode: 'merge' | 'replace' = 'merge'
): Promise<{
  importedCount: number;
  updatedCount: number;
  skippedCount: number;
  historyCount: number;
  archive: ArchiveItem[];
  createdSafetyBackup: boolean;
}> {
  const checked = validateBackupPayload(rawPayload);
  if (!checked.valid || !checked.payload) {
    throw new Error(checked.error || 'Tệp sao lưu không hợp lệ.');
  }
  const payload = checked.payload;

  const db = await openDB();
  const readTx = db.transaction([STORE_ARCHIVE, STORE_HISTORY], 'readonly');
  const existingArchive = await requestToPromise<ArchiveItem[]>(
    readTx.objectStore(STORE_ARCHIVE).getAll()
  );
  const existingHistory = await requestToPromise<ReviewAttempt[]>(
    readTx.objectStore(STORE_HISTORY).getAll()
  );

  // Automatic pre-replace safety backup inside STORE_META
  let createdSafetyBackup = false;
  if (mode === 'replace') {
    const safetySnapshot: BackupPayload = {
      app: 'HANGUL_AI_PRIVATE',
      version: 3,
      schemaVersion: 3,
      exportedAt: Date.now(),
      archive: existingArchive.map(normalizeArchiveItem),
      history: existingHistory,
    };
    const metaTx = db.transaction(STORE_META, 'readwrite');
    metaTx.objectStore(STORE_META).put({
      key: META_PRE_REPLACE_BACKUP,
      createdAt: safetySnapshot.exportedAt,
      payload: safetySnapshot,
    });
    await waitTx(metaTx);
    createdSafetyBackup = true;
  }

  const seenHistoryKeys = new Set(
    existingHistory.map((h) => `${h.itemId}:${h.timestamp}:${h.rating}`)
  );

  let nextArchive: ArchiveItem[];
  let importedCount = 0;
  let updatedCount = 0;
  let skippedCount = checked.skippedInvalidItems;

  if (mode === 'merge') {
    const mergedRes = mergeBackupArchiveItems(existingArchive, payload.archive);
    nextArchive = mergedRes.merged;
    importedCount = mergedRes.addedCount;
    updatedCount = mergedRes.updatedCount;
    skippedCount += mergedRes.skippedCount;
  } else {
    nextArchive = payload.archive.map(normalizeArchiveItem).sort((a, b) => b.updatedAt - a.updatedAt);
    importedCount = nextArchive.length;
  }

  const tx = db.transaction([STORE_ARCHIVE, STORE_HISTORY, STORE_META], 'readwrite');
  try {
    const archStore = tx.objectStore(STORE_ARCHIVE);
    const histStore = tx.objectStore(STORE_HISTORY);

    if (mode === 'replace') {
      archStore.clear();
      // Review History is always preserved & deduplicated, never wiped during backup import
    }

    for (const item of nextArchive) {
      archStore.put(normalizeArchiveItem(item));
    }

    let historyCount = 0;
    for (const h of payload.history) {
      const hk = `${h.itemId}:${h.timestamp}:${h.rating}`;
      if (!seenHistoryKeys.has(hk)) {
        histStore.add(h);
        seenHistoryKeys.add(hk);
        historyCount += 1;
      }
    }

    tx.objectStore(STORE_META).put({ key: 'seeded_v1', value: true });
    await waitTx(tx);

    return {
      importedCount,
      updatedCount,
      skippedCount,
      historyCount,
      archive: nextArchive,
      createdSafetyBackup,
    };
  } catch (err) {
    // Attempt automatic rollback from pre-replace safety backup if transaction failed
    if (mode === 'replace' && createdSafetyBackup) {
      try {
        await restorePreReplaceBackup();
      } catch {
        // Ignore rollback error; rethrow original
      }
    }
    throw err;
  }
}

export async function clearAllPersonalData(): Promise<void> {
  const db = await openDB();
  const stores = [
    STORE_ARCHIVE,
    STORE_HISTORY,
    STORE_CACHE,
    STORE_OUTBOX,
    STORE_TOMBSTONES,
    STORE_META,
  ];
  const tx = db.transaction(stores, 'readwrite');
  for (const name of stores) {
    if (name !== STORE_META) {
      tx.objectStore(name).clear();
    }
  }
  const metaStore = tx.objectStore(STORE_META);
  metaStore.delete(META_PRE_REPLACE_BACKUP);
  metaStore.put({ key: 'seeded_v1', value: true });
  await waitTx(tx);
}
