import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { ArchiveItem, ArchiveRevision, ReviewAttempt } from '../types/hangul';
import { normalizeArchiveItem } from '../utils/archiveMatch';
import { StreakState, normalizeStreakState } from '../utils/streak';
import { db, handleFirestoreError, OperationType } from './firebase';

const MAX_ARCHIVE_QUERY = 300;
const ID_SAFE_RE = /^[a-zA-Z0-9_-]+$/;

function sanitizeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  return ID_SAFE_RE.test(cleaned) && cleaned.length > 0
    ? cleaned
    : `arch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function clampStr(val: string | undefined, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.slice(0, maxLen);
}

/**
 * Recursively strips undefined keys so Firestore accepts payloads cleanly.
 */
function stripUndefined<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map((v) => stripUndefined(v)) as unknown as T;
  }
  if (input && typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return input;
}

const OPTIONAL_ARCHIVE_KEYS = [
  'senseId',
  'meaningEn',
  'romanization',
  'pronunciation',
  'wordSnapshot',
  'grammarSnapshot',
  'sentenceSnapshot',
  'comparisonSnapshot',
  'lastRevisionId',
  'linkedKnowledgeRefs',
] as const;

function toArchivePayload(rawItem: ArchiveItem, uid: string) {
  const item = normalizeArchiveItem(rawItem);
  const id = sanitizeDocId(item.id);
  const topik = Math.min(6, Math.max(1, Math.round(item.topikLevel || 1)));
  const importance = item.importance === 1 || item.importance === 3 ? item.importance : 2;
  const tags = (Array.isArray(item.tags) ? item.tags : [])
    .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
    .slice(0, 20)
    .map((t) => t.trim().slice(0, 64));
  const examples = (Array.isArray(item.examples) ? item.examples : [])
    .slice(0, 20)
    .map((ex) => stripUndefined({
      korean: clampStr(ex.korean, 600),
      vietnamese: clampStr(ex.vietnamese, 600),
      ...(ex.romanization ? { romanization: clampStr(ex.romanization, 600) } : {}),
      ...(ex.english ? { english: clampStr(ex.english, 600) } : {}),
      ...(ex.level ? { level: clampStr(ex.level, 40) } : {}),
      ...(ex.note ? { note: clampStr(ex.note, 400) } : {}),
    }));

  const payload: Record<string, unknown> = {
    ownerId: uid,
    id,
    canonicalKey: clampStr(item.canonicalKey || item.korean, 300),
    category: item.category,
    title: clampStr(item.title || item.korean, 300) || 'Mục đã lưu',
    korean: clampStr(item.korean, 1000) || ' ',
    dictionaryForm: clampStr(item.dictionaryForm || item.korean, 1000),
    meaningVi: clampStr(item.meaningVi, 1000) || '—',
    explanationVi: clampStr(item.explanationVi, 4000),
    topikLevel: topik,
    topic: clampStr(item.topic || 'Chung', 160),
    folder: clampStr(item.folder || 'Chung', 120),
    tags,
    importance,
    notes: clampStr(item.notes, 2000),
    examples,
    srs: stripUndefined({
      intervalDays: Math.min(365, Math.max(0, Number(item.srs.intervalDays) || 0)),
      easeFactor: Math.min(5, Math.max(1, Number(item.srs.easeFactor) || 2.5)),
      repetitions: Math.min(10000, Math.max(0, Math.round(item.srs.repetitions || 0))),
      lapses: Math.min(10000, Math.max(0, Math.round(item.srs.lapses || 0))),
      nextReviewAt: Number(item.srs.nextReviewAt) || Date.now(),
      stepIndex: Math.min(20, Math.max(0, Math.round(item.srs.stepIndex || 0))),
      stability: Math.min(10000, Math.max(0, Number(item.srs.stability) || 1)),
      mastery: item.srs.mastery || 'new',
      totalReviews: Math.min(100000, Math.max(0, Math.round(item.srs.totalReviews || 0))),
      correctReviews: Math.min(100000, Math.max(0, Math.round(item.srs.correctReviews || 0))),
      ...(item.srs.lastReviewedAt ? { lastReviewedAt: item.srs.lastReviewedAt } : {}),
      ...(item.srs.lastRating ? { lastRating: item.srs.lastRating } : {}),
      ...(item.srs.averageResponseMs ? { averageResponseMs: item.srs.averageResponseMs } : {}),
    }),
    clientCreatedAt: Number(item.createdAt) || Date.now(),
    clientUpdatedAt: Number(item.updatedAt) || Date.now(),
  };

  if (item.senseId) payload.senseId = clampStr(item.senseId, 128);
  if (item.meaningEn) payload.meaningEn = clampStr(item.meaningEn, 1000);
  if (item.romanization) payload.romanization = clampStr(item.romanization, 1000);
  if (item.pronunciation) payload.pronunciation = clampStr(item.pronunciation, 1000);
  if (item.wordSnapshot) payload.wordSnapshot = stripUndefined(item.wordSnapshot);
  if (item.grammarSnapshot) payload.grammarSnapshot = stripUndefined(item.grammarSnapshot);
  if (item.sentenceSnapshot) payload.sentenceSnapshot = stripUndefined(item.sentenceSnapshot);
  if (item.comparisonSnapshot) payload.comparisonSnapshot = stripUndefined(item.comparisonSnapshot);
  if (typeof item.currentVersion === 'number' && Number.isFinite(item.currentVersion) && item.currentVersion >= 1) {
    payload.currentVersion = Math.min(100000, Math.max(1, Math.round(item.currentVersion)));
  }
  if (item.lastRevisionId) payload.lastRevisionId = clampStr(item.lastRevisionId, 128);
  if (Array.isArray(item.linkedKnowledgeRefs) && item.linkedKnowledgeRefs.length > 0) {
    payload.linkedKnowledgeRefs = stripUndefined(item.linkedKnowledgeRefs.slice(0, 100));
  }

  return { id, payload };
}

function fromFirestoreArchiveDoc(data: Record<string, unknown>): ArchiveItem {
  return normalizeArchiveItem({
    id: String(data.id || ''),
    canonicalKey: String(data.canonicalKey || ''),
    senseId: typeof data.senseId === 'string' ? data.senseId : undefined,
    category: data.category as ArchiveItem['category'],
    title: String(data.title || ''),
    korean: String(data.korean || ''),
    dictionaryForm: String(data.dictionaryForm || ''),
    meaningVi: String(data.meaningVi || ''),
    meaningEn: typeof data.meaningEn === 'string' ? data.meaningEn : undefined,
    romanization: typeof data.romanization === 'string' ? data.romanization : undefined,
    pronunciation: typeof data.pronunciation === 'string' ? data.pronunciation : undefined,
    explanationVi: String(data.explanationVi || ''),
    topikLevel: Number(data.topikLevel) || 1,
    topic: String(data.topic || 'Chung'),
    folder: String(data.folder || 'Chung'),
    tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
    importance: (data.importance === 1 || data.importance === 3 ? data.importance : 2) as 1 | 2 | 3,
    notes: String(data.notes || ''),
    examples: Array.isArray(data.examples) ? (data.examples as ArchiveItem['examples']) : [],
    wordSnapshot: data.wordSnapshot as ArchiveItem['wordSnapshot'],
    grammarSnapshot: data.grammarSnapshot as ArchiveItem['grammarSnapshot'],
    sentenceSnapshot: data.sentenceSnapshot as ArchiveItem['sentenceSnapshot'],
    comparisonSnapshot: data.comparisonSnapshot as ArchiveItem['comparisonSnapshot'],
    currentVersion: typeof data.currentVersion === 'number' ? data.currentVersion : undefined,
    lastRevisionId: typeof data.lastRevisionId === 'string' ? data.lastRevisionId : undefined,
    linkedKnowledgeRefs: Array.isArray(data.linkedKnowledgeRefs)
      ? (data.linkedKnowledgeRefs as ArchiveItem['linkedKnowledgeRefs'])
      : undefined,
    srs: data.srs as ArchiveItem['srs'],
    createdAt: Number(data.clientCreatedAt) || Date.now(),
    updatedAt: Number(data.clientUpdatedAt) || Date.now(),
  });
}

export async function upsertCloudUserProfile(
  uid: string,
  streak: StreakState,
  displayName?: string | null
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const normalized = normalizeStreakState(streak);
  const safeName = clampStr(displayName || undefined, 120);
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        ...(safeName ? { displayName: safeName } : {}),
        dailyGoal: normalized.dailyGoal,
        streakCount: normalized.streakCount,
        longestStreak: normalized.longestStreak,
        lastStudyDate: normalized.lastStudyDate,
        todayDate: normalized.todayDate,
        todayCount: normalized.todayCount,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...(safeName ? { displayName: safeName } : {}),
        dailyGoal: normalized.dailyGoal,
        streakCount: normalized.streakCount,
        longestStreak: normalized.longestStreak,
        lastStudyDate: normalized.lastStudyDate,
        todayDate: normalized.todayDate,
        todayCount: normalized.todayCount,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchCloudUserProfile(uid: string): Promise<StreakState | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return normalizeStreakState({
      dailyGoal: Number(d.dailyGoal) || 10,
      streakCount: Number(d.streakCount) || 0,
      longestStreak: Number(d.longestStreak) || 0,
      lastStudyDate: typeof d.lastStudyDate === 'string' ? d.lastStudyDate : '',
      todayDate: typeof d.todayDate === 'string' ? d.todayDate : '',
      todayCount: Number(d.todayCount) || 0,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export function subscribeCloudProfile(
  uid: string,
  onUpdate: (streak: StreakState) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) return;
      const d = snap.data();
      onUpdate(
        normalizeStreakState({
          dailyGoal: Number(d.dailyGoal) || 10,
          streakCount: Number(d.streakCount) || 0,
          longestStreak: Number(d.longestStreak) || 0,
          lastStudyDate: typeof d.lastStudyDate === 'string' ? d.lastStudyDate : '',
          todayDate: typeof d.todayDate === 'string' ? d.todayDate : '',
          todayCount: Number(d.todayCount) || 0,
        })
      );
    },
    (err) => {
      if (onError) {
        onError(err);
      } else {
        handleFirestoreError(err, OperationType.GET, path);
      }
    }
  );
}

export function subscribeCloudArchive(
  uid: string,
  onItems: (items: ArchiveItem[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const colPath = `users/${uid}/archive`;
  const q = query(
    collection(db, 'users', uid, 'archive'),
    where('ownerId', '==', uid),
    limit(MAX_ARCHIVE_QUERY)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => fromFirestoreArchiveDoc(d.data() as Record<string, unknown>))
        .sort((a, b) => b.updatedAt - a.updatedAt);
      onItems(items);
    },
    (err) => {
      if (onError) {
        onError(err);
      } else {
        handleFirestoreError(err, OperationType.LIST, colPath);
      }
    }
  );
}

export async function fetchCloudArchive(uid: string): Promise<ArchiveItem[]> {
  const colPath = `users/${uid}/archive`;
  try {
    const q = query(
      collection(db, 'users', uid, 'archive'),
      where('ownerId', '==', uid),
      limit(MAX_ARCHIVE_QUERY)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => fromFirestoreArchiveDoc(d.data() as Record<string, unknown>))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function upsertCloudArchiveItem(uid: string, item: ArchiveItem): Promise<void> {
  const { id, payload } = toArchivePayload(item, uid);
  const path = `users/${uid}/archive/${id}`;
  const ref = doc(db, 'users', uid, 'archive', id);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingData = snap.data() as Record<string, unknown>;
      const { ownerId: _o, id: _i, clientCreatedAt: _c, ...updatable } = payload;
      // Explicitly delete removed/incompatible snapshot & optional fields in Firestore
      const deletions: Record<string, ReturnType<typeof deleteField>> = {};
      for (const optKey of OPTIONAL_ARCHIVE_KEYS) {
        if (!(optKey in updatable) && optKey in existingData) {
          deletions[optKey] = deleteField();
        }
      }
      await updateDoc(ref, {
        ...updatable,
        ...deletions,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function upsertCloudRevision(uid: string, revision: ArchiveRevision): Promise<void> {
  const itemId = sanitizeDocId(revision.itemId);
  const revId = sanitizeDocId(revision.revisionId);
  const path = `users/${uid}/archive/${itemId}/revisions/${revId}`;
  const safeVersion = Math.min(100000, Math.max(1, Math.round(Number(revision.version) || 1)));
  const safeExamples = (Array.isArray(revision.examples) ? revision.examples : [])
    .slice(0, 20)
    .map((ex) =>
      stripUndefined({
        korean: clampStr(ex.korean, 600),
        vietnamese: clampStr(ex.vietnamese, 600),
        ...(ex.romanization ? { romanization: clampStr(ex.romanization, 600) } : {}),
        ...(ex.english ? { english: clampStr(ex.english, 600) } : {}),
        ...(ex.level ? { level: clampStr(ex.level, 40) } : {}),
        ...(ex.note ? { note: clampStr(ex.note, 400) } : {}),
      })
    );
  try {
    await setDoc(
      doc(db, 'users', uid, 'archive', itemId, 'revisions', revId),
      stripUndefined({
        ownerId: uid,
        revisionId: revId,
        itemId,
        version: safeVersion,
        category: revision.category,
        title: clampStr(revision.title, 300),
        korean: clampStr(revision.korean, 1000),
        dictionaryForm: clampStr(revision.dictionaryForm, 1000),
        canonicalKey: clampStr(revision.canonicalKey, 300),
        meaningVi: clampStr(revision.meaningVi, 1000),
        ...(revision.meaningEn ? { meaningEn: clampStr(revision.meaningEn, 1000) } : {}),
        ...(revision.pronunciation ? { pronunciation: clampStr(revision.pronunciation, 1000) } : {}),
        explanationVi: clampStr(revision.explanationVi, 4000),
        examples: safeExamples,
        analyzedAt: Number(revision.analyzedAt) || Date.now(),
        source: revision.source,
        sourceHash: clampStr(revision.sourceHash, 128),
        reason: clampStr(revision.reason, 300),
        ...(revision.changeNote ? { changeNote: clampStr(revision.changeNote, 500) } : {}),
        ...(revision.wordSnapshot ? { wordSnapshot: revision.wordSnapshot } : {}),
        ...(revision.grammarSnapshot ? { grammarSnapshot: revision.grammarSnapshot } : {}),
        ...(revision.sentenceSnapshot ? { sentenceSnapshot: revision.sentenceSnapshot } : {}),
        ...(revision.comparisonSnapshot ? { comparisonSnapshot: revision.comparisonSnapshot } : {}),
        createdAt: serverTimestamp(),
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function batchUpsertCloudArchiveItems(
  uid: string,
  items: ArchiveItem[]
): Promise<number> {
  if (items.length === 0) return 0;
  const colPath = `users/${uid}/archive`;
  try {
    // Load existing docs once when batching larger syncs so updates preserve immutable createdAt
    // and remove deleted optional/snapshot fields via deleteField().
    const existingMap = new Map<string, Record<string, unknown>>();
    if (items.length > 8) {
      const q = query(
        collection(db, 'users', uid, 'archive'),
        where('ownerId', '==', uid),
        limit(MAX_ARCHIVE_QUERY)
      );
      const snap = await getDocs(q);
      for (const d of snap.docs) {
        existingMap.set(d.id, d.data() as Record<string, unknown>);
      }
    } else {
      await Promise.all(
        items.map(async (item) => {
          const { id } = toArchivePayload(item, uid);
          const snap = await getDoc(doc(db, 'users', uid, 'archive', id));
          if (snap.exists()) {
            existingMap.set(id, snap.data() as Record<string, unknown>);
          }
        })
      );
    }

    const chunkSize = 40;
    let count = 0;
    for (let i = 0; i < items.length; i += chunkSize) {
      const chunk = items.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const item of chunk) {
        const { id, payload } = toArchivePayload(item, uid);
        const ref = doc(db, 'users', uid, 'archive', id);
        const existingData = existingMap.get(id);
        if (!existingData) {
          batch.set(ref, {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          const { ownerId: _o, id: _i, clientCreatedAt: _c, ...updatable } = payload;
          const deletions: Record<string, ReturnType<typeof deleteField>> = {};
          for (const optKey of OPTIONAL_ARCHIVE_KEYS) {
            if (!(optKey in updatable) && optKey in existingData) {
              deletions[optKey] = deleteField();
            }
          }
          batch.update(ref, {
            ...updatable,
            ...deletions,
            updatedAt: serverTimestamp(),
          });
        }
        count += 1;
      }
      await batch.commit();
    }
    return count;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, colPath);
  }
}

export async function deleteCloudArchiveItem(uid: string, itemId: string): Promise<void> {
  const id = sanitizeDocId(itemId);
  const path = `users/${uid}/archive/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'archive', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function appendCloudReviewHistory(uid: string, attempt: ReviewAttempt): Promise<void> {
  const attemptId = sanitizeDocId(`att-${attempt.timestamp}-${Math.random().toString(36).slice(2, 7)}`);
  const path = `users/${uid}/history/${attemptId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'history', attemptId), {
      ownerId: uid,
      itemId: sanitizeDocId(attempt.itemId),
      itemTitle: clampStr(attempt.itemTitle, 300),
      korean: clampStr(attempt.korean, 1000),
      rating: attempt.rating,
      usedHint: Boolean(attempt.usedHint),
      responseTimeMs: Math.min(3600000, Math.max(0, Number(attempt.responseTimeMs) || 0)),
      isCorrect: Boolean(attempt.isCorrect),
      kind: clampStr(attempt.kind, 64),
      ...(attempt.userAnswer ? { userAnswer: clampStr(attempt.userAnswer, 1000) } : {}),
      correctAnswer: clampStr(attempt.correctAnswer, 1000),
      nextIntervalDays: Math.min(365, Math.max(0, Number(attempt.nextIntervalDays) || 0)),
      timestamp: Number(attempt.timestamp) || Date.now(),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}
