import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  ActiveTab,
  AnalysisResult,
  AnalyzerSubTab,
  ArchiveItem,
  ArchiveRevision,
  Morpheme,
  ReviewAttempt,
  SaveModalDraft,
  SyntaxNode,
  ThemeMode,
} from './types/hangul';
import {
  appendReviewHistory,
  batchSaveArchiveItems,
  deleteArchiveItem,
  enqueueSyncOutbox,
  getCachedAnalysis,
  getSyncOutbox,
  getTombstones,
  invalidateCachedAnalysis,
  loadInitialArchive,
  recordTombstone,
  removeSyncOutboxEntry,
  replaceAllLocalArchive,
  saveArchiveItem,
  saveArchiveRevision,
  saveCachedAnalysis,
} from './utils/archiveDb';
import {
  ANALYSIS_PROMPT_VERSION,
  ANALYSIS_SCHEMA_VERSION,
  buildAnalysisCacheKey,
  buildCanonicalKey,
  lookupArchiveKnowledge,
  normalizeArchiveItem,
  sanitizeSnapshotsForCategory,
} from './utils/archiveMatch';
import { computeContentHash, mergeLocalAndCloudArchive } from './utils/syncMerge';
import { isDueForReview } from './utils/srs';
import {
  loadLocalStreakState,
  mergeStreakStates,
  normalizeStreakState,
  recordStudyReview,
  saveLocalStreakState,
  StreakState,
} from './utils/streak';
import {
  SEED_GRAMMAR_ANALYSIS,
  SEED_SENTENCE_ANALYSIS,
  SEED_WORD_ANALYSIS,
} from './utils/seedData';
import { auth, googleProvider } from './services/firebase';
import {
  appendCloudReviewHistory,
  batchUpsertCloudArchiveItems,
  deleteCloudArchiveItem,
  fetchCloudUserProfile,
  subscribeCloudArchive,
  subscribeCloudProfile,
  upsertCloudArchiveItem,
  upsertCloudRevision,
  upsertCloudUserProfile,
} from './services/cloudSync';
import { Header } from './components/Header';
import { AnalyzerInput } from './components/AnalyzerInput';
import { SentenceAnalyzerView } from './components/SentenceAnalyzerView';
import { WordAnalyzerView } from './components/WordAnalyzerView';
import { GrammarAnalyzerView } from './components/GrammarAnalyzerView';
import { ComparisonAnalyzerView } from './components/ComparisonAnalyzerView';
import { MultiItemAnalyzerView } from './components/MultiItemAnalyzerView';
import { InspectorDrawer } from './components/InspectorDrawer';
import { SaveKnowledgeModal } from './components/SaveKnowledgeModal';
import { BatchSaveModal } from './components/BatchSaveModal';
import { EditArchiveModal } from './components/EditArchiveModal';
import { RevisionHistoryModal } from './components/RevisionHistoryModal';
import { ArchiveView } from './components/ArchiveView';
import { ReviewView } from './components/ReviewView';
import { DataPrivacyModal } from './components/DataPrivacyModal';
import { HelpModal } from './components/HelpModal';
import { DoodleWavyDivider } from './components/DoodleIcons';
import { subscribeTtsEvents } from './utils/tts';

function readInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  const saved = window.localStorage.getItem('hangul_ai_theme');
  if (saved === 'dark' || saved === 'light') return saved;
  return 'light';
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(readInitialTheme);
  const [activeTab, setActiveTab] = useState<ActiveTab>('analyzer');
  const [inputText, setInputText] = useState(SEED_SENTENCE_ANALYSIS.inputRaw);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(
    SEED_SENTENCE_ANALYSIS
  );
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isDeepAnalyzing, setIsDeepAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);

  const [selectedMorpheme, setSelectedMorpheme] = useState<Morpheme | null>(null);
  const [selectedNode, setSelectedNode] = useState<SyntaxNode | null>(null);
  const [sentenceSubTab, setSentenceSubTab] = useState<AnalyzerSubTab>('overview');

  const [archive, setArchive] = useState<ArchiveItem[]>([]);
  const [streak, setStreak] = useState<StreakState>(() => loadLocalStreakState());
  const [reviewQueue, setReviewQueue] = useState<ArchiveItem[] | null>(null);
  const [saveDraft, setSaveDraft] = useState<SaveModalDraft | null>(null);
  const [batchDrafts, setBatchDrafts] = useState<SaveModalDraft[] | null>(null);
  const [editingItem, setEditingItem] = useState<ArchiveItem | null>(null);
  const [historyItem, setHistoryItem] = useState<ArchiveItem | null>(null);
  const [pendingReanalysis, setPendingReanalysis] = useState<{
    existingItem: ArchiveItem;
    newResult: AnalysisResult;
  } | null>(null);
  const [showDataModal, setShowDataModal] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Firebase Auth & Cloud Sync state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [cloudIds, setCloudIds] = useState<Set<string>>(() => new Set());
  const localSnapshotRef = useRef<ArchiveItem[]>([]);

  const toastTimerRef = useRef<number | null>(null);

  const showToast = (msg: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToastMsg(msg);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 3400);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Surface Gemini AI TTS playback/connection errors as clean toast notifications
  useEffect(() => {
    return subscribeTtsEvents((evt) => {
      if (evt.type === 'error' && evt.message) {
        showToast(evt.message);
      }
    });
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    window.localStorage.setItem('hangul_ai_theme', theme);
  }, [theme]);

  // Load local IndexedDB immediately so the app feels instant offline & online
  useEffect(() => {
    loadInitialArchive().then((items) => {
      localSnapshotRef.current = items;
      setArchive(items);
    });
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Cloud Sync listeners when authenticated
  const uid = user?.uid ?? null;
  useEffect(() => {
    if (!authReady || !uid) {
      setCloudIds(new Set());
      return;
    }

    let cancelled = false;

    // One-time profile pull & merge (never write inside onSnapshot)
    fetchCloudUserProfile(uid)
      .then((cloudProfile) => {
        if (cancelled) return;
        const localProfile = loadLocalStreakState();
        if (cloudProfile) {
          const merged = mergeStreakStates(localProfile, cloudProfile);
          setStreak(merged);
          saveLocalStreakState(merged);
        } else {
          const normalized = normalizeStreakState(localProfile);
          setStreak(normalized);
          saveLocalStreakState(normalized);
          void upsertCloudUserProfile(uid, normalized, auth.currentUser?.displayName);
        }
      })
      .catch(() => {
        // Keep local streak state silently if offline
      });

    const unsubProfile = subscribeCloudProfile(
      uid,
      (cloudProfile) => {
        if (cancelled) return;
        setStreak(cloudProfile);
        saveLocalStreakState(cloudProfile);
      },
      () => {
        // Graceful fallback if offline
      }
    );

    const unsubArchive = subscribeCloudArchive(
      uid,
      (cloudItems) => {
        if (cancelled) return;
        void (async () => {
          const [tombstones, outbox] = await Promise.all([getTombstones(), getSyncOutbox()]);
          if (cancelled) return;

          const pendingUpsertIds = new Set(
            outbox.filter((o) => o.operation === 'upsert').map((o) => o.itemId)
          );
          const mergeRes = mergeLocalAndCloudArchive(
            localSnapshotRef.current,
            cloudItems,
            tombstones,
            pendingUpsertIds
          );

          localSnapshotRef.current = mergeRes.merged;
          setArchive(mergeRes.merged);
          await replaceAllLocalArchive(mergeRes.merged);

          const nextCloudIds = new Set(cloudItems.map((it) => it.id));
          setCloudIds(nextCloudIds);

          // Push local-only or newer local records without overwriting newer cloud records
          if (mergeRes.toPushToCloud.length > 0) {
            void batchUpsertCloudArchiveItems(uid, mergeRes.toPushToCloud)
              .then(async () => {
                for (const pushed of mergeRes.toPushToCloud) {
                  await removeSyncOutboxEntry(`upsert:${pushed.id}`);
                }
                setCloudIds((prev) => new Set([...prev, ...mergeRes.toPushToCloud.map((x) => x.id)]));
              })
              .catch(() => undefined);
          }

          // Propagate offline deletions recorded via tombstones
          for (const delId of mergeRes.toDeleteFromCloud) {
            void deleteCloudArchiveItem(uid, delId)
              .then(() => removeSyncOutboxEntry(`delete:${delId}`))
              .catch(() => undefined);
          }
        })();
      },
      () => {
        // Graceful fallback if offline
      }
    );

    return () => {
      cancelled = true;
      unsubProfile();
      unsubArchive();
    };
  }, [authReady, uid]);

  // Local items that haven't been pushed to cloud yet
  const localUnsyncedItems = useMemo(() => {
    if (!user) return [];
    return archive.filter((item) => !cloudIds.has(item.id));
  }, [user, archive, cloudIds]);

  // Global Escape key closes modals/drawer in priority order
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (historyItem) {
        setHistoryItem(null);
      } else if (editingItem) {
        setEditingItem(null);
      } else if (batchDrafts) {
        setBatchDrafts(null);
      } else if (saveDraft) {
        setSaveDraft(null);
      } else if (showDataModal) {
        setShowDataModal(false);
      } else if (showHelp) {
        setShowHelp(false);
      } else if (selectedMorpheme || selectedNode) {
        setSelectedMorpheme(null);
        setSelectedNode(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [historyItem, editingItem, batchDrafts, saveDraft, showDataModal, showHelp, selectedMorpheme, selectedNode]);

  const dueCount = useMemo(
    () => archive.filter((item) => isDueForReview(item)).length,
    [archive]
  );

  const handleSignIn = async () => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      showToast(`Đã đăng nhập: ${cred.user.displayName || cred.user.email || 'Google'}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('popup-closed-by-user')) return;
      showToast('Không thể đăng nhập lúc này. Hãy thử lại sau.');
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      setCloudIds(new Set());
      showToast('Đã đăng xuất. Dữ liệu cục bộ vẫn được giữ trên máy.');
    } catch {
      showToast('Không thể đăng xuất lúc này.');
    }
  };

  const handlePushLocalToCloud = async () => {
    if (!uid) return;
    setIsSyncing(true);
    try {
      const toPush = archive.filter((item) => !cloudIds.has(item.id));
      const count = await batchUpsertCloudArchiveItems(uid, toPush);
      await upsertCloudUserProfile(uid, streak, auth.currentUser?.displayName);
      setCloudIds(new Set([...cloudIds, ...toPush.map((it) => it.id)]));
      showToast(`Đã đồng bộ ${count} mục lên tài khoản Google.`);
    } finally {
      setIsSyncing(false);
    }
  };

  const buildRevisionFromItem = (
    item: ArchiveItem,
    version: number,
    source: ArchiveRevision['source'],
    reason: string,
    changeNote?: string
  ): ArchiveRevision => {
    const hashPayload = JSON.stringify({
      category: item.category,
      korean: item.korean,
      meaningVi: item.meaningVi,
      explanationVi: item.explanationVi,
      examples: item.examples,
    });
    return {
      revisionId: `rev-${item.id}-v${version}-${Date.now()}`,
      itemId: item.id,
      version,
      category: item.category,
      title: item.title,
      korean: item.korean,
      dictionaryForm: item.dictionaryForm,
      canonicalKey: item.canonicalKey,
      meaningVi: item.meaningVi,
      meaningEn: item.meaningEn,
      pronunciation: item.pronunciation,
      explanationVi: item.explanationVi,
      examples: item.examples,
      analyzedAt: Date.now(),
      source,
      sourceHash: computeContentHash(hashPayload),
      reason,
      changeNote,
      wordSnapshot: item.wordSnapshot,
      grammarSnapshot: item.grammarSnapshot,
      sentenceSnapshot: item.sentenceSnapshot,
      comparisonSnapshot: item.comparisonSnapshot,
    };
  };

  const applyArchiveReuse = (raw: AnalysisResult): AnalysisResult => {
    let reusedAny = false;
    const nextVocab = raw.vocabularyList.map((w) => {
      const lookup = lookupArchiveKnowledge(archive, {
        category: 'vocabulary',
        form: w.dictionaryForm || w.word,
        meaningVi: w.meaningInContextVi || w.meaningVi,
      });
      if (lookup.status === 'saved_deep' && lookup.item?.wordSnapshot) {
        reusedAny = true;
        return lookup.item.wordSnapshot;
      }
      return w;
    });
    const nextGrammar = raw.grammarList.map((g) => {
      const lookup = lookupArchiveKnowledge(archive, {
        category: 'grammar',
        form: g.canonicalPattern || g.pattern,
        meaningVi: g.meaningVi,
      });
      if (lookup.status === 'saved_deep' && lookup.item?.grammarSnapshot) {
        reusedAny = true;
        return lookup.item.grammarSnapshot;
      }
      return g;
    });
    return {
      ...raw,
      vocabularyList: nextVocab,
      grammarList: nextGrammar,
      reusedFromArchive: reusedAny,
    };
  };

  const handleAnalyze = async (
    overrideText?: string,
    options?: { bypassCache?: boolean; tier?: 'structural' | 'deep' }
  ) => {
    const target = (overrideText ?? inputText).trim();
    if (!target) return;

    const looksLikeSentence = target.includes(' ') || target.includes('\n') || target.length > 14;
    const useTier1 = options?.tier === 'structural' || (options?.tier !== 'deep' && looksLikeSentence);
    const cacheCategory: 'structural' | 'sentence' | 'vocabulary' = useTier1
      ? 'structural'
      : looksLikeSentence
        ? 'sentence'
        : 'vocabulary';
    const cacheKey = buildAnalysisCacheKey({
      canonicalKey: buildCanonicalKey(useTier1 ? 'sentence' : looksLikeSentence ? 'sentence' : 'vocabulary', target),
      category: cacheCategory,
      promptVersion: ANALYSIS_PROMPT_VERSION,
      schemaVersion: ANALYSIS_SCHEMA_VERSION,
    });

    setAnalyzeError(null);
    setSelectedMorpheme(null);
    setSelectedNode(null);

    if (options?.bypassCache) {
      await invalidateCachedAnalysis(cacheKey);
    } else {
      const cached = await getCachedAnalysis(cacheKey);
      if (cached?.result) {
        const reused = applyArchiveReuse(cached.result);
        setAnalysisResult(reused);
        setInputText(target);
        setActiveTab('analyzer');
        showToast('Đã tải từ bộ nhớ đệm (không tốn lượt AI).');
        return;
      }
    }

    setIsAnalyzing(true);
    try {
      const endpoint = useTier1 ? '/api/analyze-structure' : '/api/analyze';
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: target }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Không thể phân tích nội dung.');
      }

      const freshResult = applyArchiveReuse(data as AnalysisResult);
      void saveCachedAnalysis({
        cacheKey,
        canonicalKey: buildCanonicalKey(useTier1 ? 'sentence' : 'vocabulary', target),
        category: cacheCategory,
        senseId: 'default',
        promptVersion: ANALYSIS_PROMPT_VERSION,
        schemaVersion: ANALYSIS_SCHEMA_VERSION,
        result: freshResult,
      });

      // If user explicitly reanalyzed an already-saved item, stage it for confirmation (never overwrite silently!)
      if (options?.bypassCache) {
        const match =
          archive.find(
            (it) =>
              it.category === 'sentence' &&
              it.canonicalKey === buildCanonicalKey('sentence', target)
          ) ||
          archive.find(
            (it) =>
              (it.category === 'vocabulary' || it.category === 'phrase') &&
              it.canonicalKey === buildCanonicalKey(it.category, target)
          ) ||
          archive.find(
            (it) =>
              it.category === 'grammar' &&
              it.canonicalKey === buildCanonicalKey('grammar', target)
          );
        if (match) {
          setPendingReanalysis({ existingItem: match, newResult: freshResult });
        } else {
          setPendingReanalysis(null);
        }
      } else {
        setPendingReanalysis(null);
      }

      setAnalysisResult(freshResult);
      setInputText(target);
      setActiveTab('analyzer');
    } catch (err) {
      setAnalyzeError(err instanceof Error ? err.message : 'Đã xảy ra lỗi kết nối máy chủ.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleLoadSample = (text: string) => {
    setInputText(text);
    setAnalyzeError(null);
    setSelectedMorpheme(null);
    setSelectedNode(null);

    if (text === SEED_SENTENCE_ANALYSIS.inputRaw) {
      setAnalysisResult(SEED_SENTENCE_ANALYSIS);
    } else if (text === SEED_WORD_ANALYSIS.inputRaw) {
      setAnalysisResult(SEED_WORD_ANALYSIS);
    } else if (text === SEED_GRAMMAR_ANALYSIS.inputRaw) {
      setAnalysisResult(SEED_GRAMMAR_ANALYSIS);
    } else {
      void handleAnalyze(text);
    }
  };

  const handleDeepAnalyzeAll = async () => {
    if (!analysisResult?.sentence) return;
    const words = analysisResult.vocabularyList.map((w) => w.dictionaryForm || w.word).filter(Boolean);
    const grammars = analysisResult.grammarList.map((g) => g.pattern).filter(Boolean);
    if (words.length === 0 && grammars.length === 0) {
      showToast('Chưa có từ vựng hoặc ngữ pháp nào để phân tích sâu.');
      return;
    }

    setIsDeepAnalyzing(true);
    setAnalyzeError(null);
    try {
      const resp = await fetch('/api/analyze-deep-batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          words,
          grammars,
          sentenceContext: analysisResult.sentence.original,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Không thể phân tích chi tiết toàn bộ mục.');
      }

      const nextVocab =
        Array.isArray(data.vocabularyList) && data.vocabularyList.length > 0
          ? data.vocabularyList
          : analysisResult.vocabularyList;
      const nextGrammar =
        Array.isArray(data.grammarList) && data.grammarList.length > 0
          ? data.grammarList
          : analysisResult.grammarList;

      setAnalysisResult((prev) =>
        prev
          ? {
              ...prev,
              vocabularyList: nextVocab,
              grammarList: nextGrammar,
              deepAnalyzed: true,
            }
          : prev
      );
      showToast(
        `Đã phân tích sâu ${nextVocab.length} từ vựng & ${nextGrammar.length} ngữ pháp. Bạn có thể lưu hoặc cập nhật ngay.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi kết nối khi phân tích sâu.';
      showToast(msg);
      setAnalyzeError(msg);
    } finally {
      setIsDeepAnalyzing(false);
    }
  };

  const syncItemToCloudIfSignedIn = (item: ArchiveItem) => {
    if (!uid) return;
    void upsertCloudArchiveItem(uid, item)
      .then(() => removeSyncOutboxEntry(`upsert:${item.id}`))
      .catch(() => {
        void enqueueSyncOutbox(item.id, 'upsert');
        showToast('Đã lưu cục bộ (sẽ đồng bộ khi có mạng).');
      });
  };

  const syncRevisionToCloudIfSignedIn = (rev: ArchiveRevision) => {
    if (!uid) return;
    void upsertCloudRevision(uid, rev).catch(() => undefined);
  };

  const handleSaveNewItem = async (rawItem: ArchiveItem) => {
    const item = normalizeArchiveItem({
      ...rawItem,
      currentVersion: rawItem.currentVersion || 1,
    });
    const rev = buildRevisionFromItem(
      item,
      item.currentVersion || 1,
      item.wordSnapshot || item.grammarSnapshot || item.sentenceSnapshot?.tier === 'deep'
        ? 'ai_deep'
        : 'ai_structural',
      'Lưu mới vào Kho lưu trữ'
    );
    const itemWithRev: ArchiveItem = { ...item, lastRevisionId: rev.revisionId };

    await saveArchiveItem(itemWithRev);
    await saveArchiveRevision(rev);
    localSnapshotRef.current = [itemWithRev, ...localSnapshotRef.current.filter((x) => x.id !== itemWithRev.id)];
    setArchive(localSnapshotRef.current);
    syncItemToCloudIfSignedIn(itemWithRev);
    syncRevisionToCloudIfSignedIn(rev);
    showToast(`Đã lưu “${itemWithRev.korean}” vào Kho lưu trữ.`);
  };

  const handleBatchSaveItems = async (rawItems: ArchiveItem[]) => {
    if (rawItems.length === 0) return;
    const prepared: ArchiveItem[] = [];
    for (const raw of rawItems) {
      const normalized = normalizeArchiveItem({ ...raw, currentVersion: raw.currentVersion || 1 });
      const rev = buildRevisionFromItem(normalized, 1, 'ai_structural', 'Lưu nhanh theo lô');
      await saveArchiveRevision(rev);
      syncRevisionToCloudIfSignedIn(rev);
      prepared.push({ ...normalized, lastRevisionId: rev.revisionId });
    }

    await batchSaveArchiveItems(prepared);
    const idSet = new Set(prepared.map((x) => x.id));
    localSnapshotRef.current = [...prepared, ...localSnapshotRef.current.filter((x) => !idSet.has(x.id))];
    setArchive(localSnapshotRef.current);
    if (uid) {
      void batchUpsertCloudArchiveItems(uid, prepared).catch(() => {
        for (const it of prepared) void enqueueSyncOutbox(it.id, 'upsert');
        showToast('Đã lưu cục bộ (chưa đồng bộ được lên đám mây).');
      });
    }
    showToast(`Đã lưu nhanh ${prepared.length} kiến thức mới vào Kho lưu trữ.`);
  };

  const handleEditArchiveItem = async (rawUpdated: ArchiveItem) => {
    const existing = archive.find((x) => x.id === rawUpdated.id);
    const prevVersion = existing?.currentVersion || 1;
    if (existing) {
      const oldRev = buildRevisionFromItem(existing, prevVersion, 'manual_edit', 'Lưu bản trước khi sửa thủ công');
      await saveArchiveRevision(oldRev);
      syncRevisionToCloudIfSignedIn(oldRev);
    }
    const nextVersion = prevVersion + 1;
    const clean = normalizeArchiveItem({
      ...rawUpdated,
      currentVersion: nextVersion,
      updatedAt: Date.now(),
    });
    const newRev = buildRevisionFromItem(clean, nextVersion, 'manual_edit', 'Cập nhật thủ công');
    const updated: ArchiveItem = { ...clean, lastRevisionId: newRev.revisionId };

    await saveArchiveItem(updated);
    await saveArchiveRevision(newRev);
    localSnapshotRef.current = localSnapshotRef.current
      .map((x) => (x.id === updated.id ? updated : x))
      .sort((a, b) => b.updatedAt - a.updatedAt);
    setArchive(localSnapshotRef.current);
    syncItemToCloudIfSignedIn(updated);
    syncRevisionToCloudIfSignedIn(newRev);
    showToast(`Đã cập nhật “${updated.korean}” (v${nextVersion}).`);
  };

  const handleAddExampleToExisting = async (
    existingId: string,
    draft: SaveModalDraft,
    notes: string
  ) => {
    const existing = archive.find((item) => item.id === existingId);
    if (!existing) return;
    const seen = new Set(existing.examples.map((ex) => ex.korean.replace(/\s+/g, '')));
    const mergedExamples = [...existing.examples];
    for (const ex of draft.examples) {
      const norm = ex.korean.replace(/\s+/g, '');
      if (norm && !seen.has(norm)) {
        mergedExamples.push(ex);
        seen.add(norm);
      }
    }
    const updated: ArchiveItem = {
      ...existing,
      examples: mergedExamples,
      notes: notes ? (existing.notes ? `${existing.notes}\n${notes}` : notes) : existing.notes,
      updatedAt: Date.now(),
    };
    await saveArchiveItem(updated);
    localSnapshotRef.current = [updated, ...localSnapshotRef.current.filter((x) => x.id !== updated.id)];
    setArchive(localSnapshotRef.current);
    syncItemToCloudIfSignedIn(updated);
    showToast(`Đã thêm ví dụ mới vào “${existing.korean}”.`);
  };

  const handleUpdateExistingSnapshot = async (
    existingId: string,
    draft: SaveModalDraft,
    notes: string
  ) => {
    const existing = archive.find((item) => item.id === existingId);
    if (!existing) return;

    const prevVersion = existing.currentVersion || 1;
    // Archive old version BEFORE overwriting
    const oldRev = buildRevisionFromItem(
      existing,
      prevVersion,
      draft.source || 'ai_deep',
      'Bản lưu trước khi cập nhật snapshot'
    );
    await saveArchiveRevision(oldRev);
    syncRevisionToCloudIfSignedIn(oldRev);

    const policy = draft.examplePolicy ?? 'merge';
    let nextExamples = existing.examples;
    if (policy === 'replace') {
      nextExamples = draft.examples.length > 0 ? draft.examples : existing.examples;
    } else {
      const seen = new Set(existing.examples.map((ex) => ex.korean.replace(/\s+/g, '')));
      nextExamples = [...existing.examples];
      for (const ex of draft.examples) {
        const norm = ex.korean.replace(/\s+/g, '');
        if (norm && !seen.has(norm)) {
          nextExamples.push(ex);
          seen.add(norm);
        }
      }
    }

    const nextCategory = draft.category || existing.category;
    const nextDictionaryForm = draft.dictionaryForm || existing.dictionaryForm;
    const nextKorean = draft.korean || existing.korean;
    // Strip ALL incompatible snapshots cleanly (NEVER fall back to existing incompatible snapshot!)
    const cleanSnapshots = sanitizeSnapshotsForCategory(nextCategory, {
      wordSnapshot: draft.wordSnapshot,
      grammarSnapshot: draft.grammarSnapshot,
      sentenceSnapshot: draft.sentenceSnapshot,
      comparisonSnapshot: draft.comparisonSnapshot,
    });

    const nextVersion = prevVersion + 1;
    const candidateUpdated: ArchiveItem = {
      id: existing.id,
      createdAt: existing.createdAt,
      srs: existing.srs,
      folder: existing.folder,
      tags: existing.tags,
      importance: existing.importance,
      category: nextCategory,
      title: draft.title || existing.title,
      korean: nextKorean,
      dictionaryForm: nextDictionaryForm,
      canonicalKey: buildCanonicalKey(nextCategory, nextDictionaryForm || nextKorean),
      senseId: draft.senseId ?? existing.senseId,
      meaningVi: draft.meaningVi || existing.meaningVi,
      meaningEn: draft.meaningEn ?? existing.meaningEn,
      romanization: draft.romanization ?? existing.romanization,
      pronunciation: draft.pronunciation ?? existing.pronunciation,
      explanationVi: draft.explanationVi || existing.explanationVi,
      topikLevel: draft.topikLevel || existing.topikLevel,
      topic: draft.topic || existing.topic,
      examples: nextExamples,
      ...cleanSnapshots,
      notes: notes ? (existing.notes ? `${existing.notes}\n${notes}` : notes) : existing.notes,
      currentVersion: nextVersion,
      updatedAt: Date.now(),
    };

    const newRev = buildRevisionFromItem(
      candidateUpdated,
      nextVersion,
      draft.source || 'ai_deep',
      'Cập nhật snapshot mới',
      draft.changeNote
    );
    const updated: ArchiveItem = { ...candidateUpdated, lastRevisionId: newRev.revisionId };

    await saveArchiveItem(updated);
    await saveArchiveRevision(newRev);
    localSnapshotRef.current = [updated, ...localSnapshotRef.current.filter((x) => x.id !== updated.id)];
    setArchive(localSnapshotRef.current);
    syncItemToCloudIfSignedIn(updated);
    syncRevisionToCloudIfSignedIn(newRev);
    setPendingReanalysis(null);
    showToast(`Đã cập nhật “${updated.korean}” lên phiên bản v${nextVersion}.`);
  };

  const handleRestoreRevision = async (itemId: string, revision: ArchiveRevision) => {
    const existing = archive.find((item) => item.id === itemId);
    if (!existing) return;

    const nextVersion = (existing.currentVersion || 1) + 1;
    const cleanSnapshots = sanitizeSnapshotsForCategory(revision.category, {
      wordSnapshot: revision.wordSnapshot,
      grammarSnapshot: revision.grammarSnapshot,
      sentenceSnapshot: revision.sentenceSnapshot,
      comparisonSnapshot: revision.comparisonSnapshot,
    });

    const restoredCandidate: ArchiveItem = {
      ...existing,
      // Keep id, createdAt, srs, folder, tags, importance, notes intact!
      category: revision.category,
      title: revision.title,
      korean: revision.korean,
      dictionaryForm: revision.dictionaryForm,
      canonicalKey: buildCanonicalKey(revision.category, revision.dictionaryForm || revision.korean),
      meaningVi: revision.meaningVi,
      meaningEn: revision.meaningEn,
      pronunciation: revision.pronunciation,
      explanationVi: revision.explanationVi,
      examples: revision.examples,
      ...cleanSnapshots,
      currentVersion: nextVersion,
      updatedAt: Date.now(),
    };

    const newRev = buildRevisionFromItem(
      restoredCandidate,
      nextVersion,
      'restore',
      `Khôi phục từ phiên bản v${revision.version}`
    );
    const finalItem: ArchiveItem = { ...restoredCandidate, lastRevisionId: newRev.revisionId };

    await saveArchiveItem(finalItem);
    await saveArchiveRevision(newRev);
    localSnapshotRef.current = [finalItem, ...localSnapshotRef.current.filter((x) => x.id !== finalItem.id)];
    setArchive(localSnapshotRef.current);
    syncItemToCloudIfSignedIn(finalItem);
    syncRevisionToCloudIfSignedIn(newRev);
    showToast(`Đã khôi phục “${finalItem.korean}” về nội dung v${revision.version} (tạo v${nextVersion}).`);
  };

  const handleConfirmPendingReanalysis = async () => {
    if (!pendingReanalysis) return;
    const { existingItem, newResult } = pendingReanalysis;
    if (existingItem.category === 'sentence' && newResult.sentence) {
      await handleUpdateExistingSnapshot(
        existingItem.id,
        {
          category: 'sentence',
          title: newResult.sentence.original,
          korean: newResult.sentence.original,
          dictionaryForm: newResult.sentence.original,
          canonicalKey: newResult.sentence.original,
          meaningVi: newResult.sentence.naturalTranslationVi,
          meaningEn: newResult.sentence.englishTranslation,
          pronunciation: newResult.sentence.actualPronunciation,
          explanationVi: newResult.sentence.notesVi || existingItem.explanationVi,
          topikLevel: newResult.sentence.topikLevel || existingItem.topikLevel,
          topic: newResult.sentence.politenessLevelVi || existingItem.topic,
          examples: [{ korean: newResult.sentence.original, vietnamese: newResult.sentence.naturalTranslationVi }],
          sentenceSnapshot: newResult,
          source: newResult.tier === 'deep' ? 'ai_deep' : 'ai_structural',
          examplePolicy: 'merge',
        },
        ''
      );
    } else if (
      (existingItem.category === 'vocabulary' || existingItem.category === 'phrase') &&
      newResult.wordDetail
    ) {
      const w = newResult.wordDetail;
      await handleUpdateExistingSnapshot(
        existingItem.id,
        {
          category: existingItem.category,
          title: w.dictionaryForm,
          korean: w.dictionaryForm,
          dictionaryForm: w.dictionaryForm,
          canonicalKey: w.dictionaryForm,
          meaningVi: w.meaningVi,
          meaningEn: w.meaningEn,
          pronunciation: w.pronunciation || w.hangulReading,
          explanationVi: w.detailedExplanationVi,
          topikLevel: w.topikLevel || existingItem.topikLevel,
          topic: w.topic || existingItem.topic,
          examples: w.examples,
          wordSnapshot: w,
          source: 'ai_deep',
          examplePolicy: 'merge',
        },
        ''
      );
    } else if (existingItem.category === 'grammar' && newResult.grammarDetail) {
      const g = newResult.grammarDetail;
      await handleUpdateExistingSnapshot(
        existingItem.id,
        {
          category: 'grammar',
          title: g.pattern,
          korean: g.pattern,
          dictionaryForm: g.pattern,
          canonicalKey: g.pattern,
          meaningVi: g.meaningVi,
          meaningEn: g.meaningEn,
          explanationVi: `${g.usageVi}\n${g.attachmentRulesVi}`,
          topikLevel: g.topikLevel || existingItem.topikLevel,
          topic: g.topic || existingItem.topic,
          examples: g.examples,
          grammarSnapshot: g,
          source: 'ai_deep',
          examplePolicy: 'merge',
        },
        ''
      );
    }
  };

  const handleDeleteArchiveItem = async (id: string) => {
    await deleteArchiveItem(id);
    await recordTombstone(id);
    localSnapshotRef.current = localSnapshotRef.current.filter((item) => item.id !== id);
    setArchive(localSnapshotRef.current);
    if (uid) {
      void deleteCloudArchiveItem(uid, id)
        .then(() => removeSyncOutboxEntry(`delete:${id}`))
        .catch(() => {
          void enqueueSyncOutbox(id, 'delete');
          showToast('Đã xóa cục bộ (sẽ đồng bộ khi có mạng).');
        });
    }
    showToast('Đã xóa mục khỏi Kho lưu trữ.');
  };

  /**
   * STRICT category-based routing when opening an existing archive item.
   * NEVER checks wordSnapshot before grammarSnapshot. NEVER calls AI.
   */
  const handleOpenExistingArchive = (item: ArchiveItem) => {
    setSelectedMorpheme(null);
    setSelectedNode(null);
    setPendingReanalysis(null);

    switch (item.category) {
      case 'grammar': {
        setAnalysisResult({
          id: `reopen-${item.id}`,
          inputRaw: item.korean,
          detectedLanguage: 'Korean',
          contentType: 'grammar',
          contentTypeLabelVi: item.grammarSnapshot ? 'Ngữ pháp (Grammar)' : 'Ngữ pháp (Cơ bản)',
          confidence: 'high',
          grammarDetail: item.grammarSnapshot ?? {
            id: item.id,
            name: item.title,
            pattern: item.dictionaryForm || item.korean,
            canonicalPattern: item.dictionaryForm || item.korean,
            canonicalKey: item.canonicalKey,
            formula: item.dictionaryForm || item.korean,
            meaningVi: item.meaningVi,
            meaningEn: item.meaningEn || '',
            usageVi: item.explanationVi || item.notes || item.meaningVi,
            attachmentRulesVi: item.notes || 'Chưa có quy tắc ghép chi tiết — nhấn Phân tích lại để bổ sung.',
            examples: item.examples,
            topikLevel: item.topikLevel,
            topic: item.topic,
          },
          vocabularyList: [],
          grammarList: [],
          analyzedAt: item.updatedAt,
        });
        break;
      }
      case 'sentence': {
        if (item.sentenceSnapshot?.sentence) {
          setAnalysisResult(item.sentenceSnapshot);
          setInputText(item.sentenceSnapshot.inputRaw || item.korean);
        } else {
          setAnalysisResult({
            id: `reopen-${item.id}`,
            inputRaw: item.korean,
            detectedLanguage: 'Korean',
            contentType: 'sentence',
            contentTypeLabelVi: 'Câu (Cơ bản)',
            confidence: 'high',
            sentence: {
              original: item.korean,
              naturalTranslationVi: item.meaningVi,
              literalTranslationVi: item.explanationVi || item.meaningVi,
              englishTranslation: item.meaningEn || '',
              romanization: '',
              actualPronunciation: item.pronunciation || '',
              topikLevel: item.topikLevel || 1,
              politenessLevelVi: item.topic || '',
              notesVi: item.notes || 'Bản ghi chưa có cây cú pháp chi tiết.',
              morphemes: [],
              parseTree: {
                id: 'fallback-root',
                labelVi: 'Câu',
                labelEn: 'Sentence',
                role: 'root',
                koreanText: item.korean,
                meaningVi: item.meaningVi,
                functionVi: 'Câu đã lưu',
                morphemeIds: [],
              },
            },
            vocabularyList: [],
            grammarList: [],
            analyzedAt: item.updatedAt,
          });
          setInputText(item.korean);
        }
        setActiveTab('analyzer');
        showToast('Đã mở lại câu từ Kho lưu trữ.');
        return;
      }
      case 'comparison': {
        setAnalysisResult({
          id: `reopen-${item.id}`,
          inputRaw: item.korean,
          detectedLanguage: 'Korean',
          contentType: 'comparison',
          contentTypeLabelVi: item.comparisonSnapshot ? 'So sánh (Comparison)' : 'So sánh (Cơ bản)',
          confidence: 'high',
          comparisonDetail: item.comparisonSnapshot,
          generalExplanationVi: item.explanationVi || item.meaningVi,
          vocabularyList: [],
          grammarList: [],
          analyzedAt: item.updatedAt,
        });
        break;
      }
      case 'vocabulary':
      case 'phrase': {
        setAnalysisResult({
          id: `reopen-${item.id}`,
          inputRaw: item.korean,
          detectedLanguage: 'Korean',
          contentType: item.category === 'phrase' ? 'phrase' : 'word',
          contentTypeLabelVi:
            item.category === 'phrase'
              ? item.wordSnapshot
                ? 'Cụm từ & Thành ngữ'
                : 'Cụm từ & Thành ngữ (Cơ bản)'
              : item.wordSnapshot
                ? 'Từ vựng (Word)'
                : 'Từ vựng (Cơ bản)',
          confidence: 'high',
          wordDetail: item.wordSnapshot ?? {
            id: item.id,
            word: item.korean,
            dictionaryForm: item.dictionaryForm || item.korean,
            canonicalKey: item.canonicalKey,
            romanization: item.romanization || '',
            pronunciation: item.pronunciation,
            pos: 'unknown',
            posLabelVi: item.category === 'phrase' ? 'Cụm từ / Thành ngữ' : 'Từ vựng',
            meaningVi: item.meaningVi,
            meaningEn: item.meaningEn || '',
            detailedExplanationVi: item.explanationVi || item.notes || item.meaningVi,
            examples: item.examples,
            topic: item.topic,
            topikLevel: item.topikLevel,
          },
          vocabularyList: [],
          grammarList: [],
          analyzedAt: item.updatedAt,
        });
        break;
      }
    }

    setInputText(item.korean);
    setActiveTab('analyzer');
    showToast(`Đã mở “${item.korean}” từ Kho lưu trữ.`);
  };

  const handleCompleteReviewAttempt = async (updatedItem: ArchiveItem, attempt: ReviewAttempt) => {
    await saveArchiveItem(updatedItem);
    await appendReviewHistory(attempt);
    setArchive((prev) => prev.map((it) => (it.id === updatedItem.id ? updatedItem : it)));

    // Update daily goal & streak counter
    const nextStreak = recordStudyReview(streak);
    const justHitGoal =
      streak.todayCount < streak.dailyGoal && nextStreak.todayCount >= nextStreak.dailyGoal;
    setStreak(nextStreak);
    saveLocalStreakState(nextStreak);

    if (justHitGoal) {
      showToast(`Chúc mừng! Bạn đã đạt mục tiêu hôm nay (Chuỗi ${nextStreak.streakCount} ngày).`);
    }

    if (uid) {
      void upsertCloudArchiveItem(uid, updatedItem).catch(() => undefined);
      void appendCloudReviewHistory(uid, attempt).catch(() => undefined);
      void upsertCloudUserProfile(uid, nextStreak, auth.currentUser?.displayName).catch(
        () => undefined
      );
    }
  };

  const handleChangeDailyGoal = (goal: number) => {
    const safeGoal = Math.min(200, Math.max(1, Math.round(goal)));
    const nextStreak = normalizeStreakState({ ...streak, dailyGoal: safeGoal });
    setStreak(nextStreak);
    saveLocalStreakState(nextStreak);
    if (uid) {
      void upsertCloudUserProfile(uid, nextStreak, auth.currentUser?.displayName).catch(
        () => undefined
      );
    }
    showToast(`Đã đặt mục tiêu ${safeGoal} thẻ mỗi ngày.`);
  };

  const handleStartReview = (items?: ArchiveItem[]) => {
    setReviewQueue(items && items.length > 0 ? items : null);
    setActiveTab('review');
  };

  return (
    <div className="pastel-paper-bg min-h-screen text-[#4E3629] dark:text-[#FDF3E7]">
      <Header
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          if (tab !== 'analyzer') {
            setSelectedMorpheme(null);
            setSelectedNode(null);
          }
          if (tab === 'review') {
            setReviewQueue(null);
          }
        }}
        dueCount={dueCount}
        onOpenHelp={() => setShowHelp(true)}
        onOpenDataModal={() => setShowDataModal(true)}
        user={user}
        onSignIn={() => void handleSignIn()}
      />

      <main className="mx-auto max-w-6xl px-4 py-6 pb-20 sm:px-6 lg:px-8">
        {activeTab === 'analyzer' && (
          <>
            <AnalyzerInput
              value={inputText}
              onChange={setInputText}
              onAnalyze={handleAnalyze}
              onLoadSample={handleLoadSample}
              isLoading={isAnalyzing}
              errorMessage={analyzeError}
              hasResult={Boolean(analysisResult)}
            />

            {pendingReanalysis && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#EAAF3E]/65 bg-[#FFDB7B]/35 px-5 py-3.5 text-xs dark:border-[#FFDB7B]/45 dark:bg-[#EAAF3E]/20">
                <div className="font-bold text-[#5C3A06] dark:text-[#FFE099]">
                  Đã có kết quả phân tích mới cho “{pendingReanalysis.existingItem.korean}” (bản đã lưu v
                  {pendingReanalysis.existingItem.currentVersion || 1} vẫn được giữ nguyên).
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleConfirmPendingReanalysis()}
                    className="rounded-full bg-[#315236] px-3.5 py-1.5 font-extrabold text-white hover:bg-[#233B27] dark:bg-[#B9D672] dark:text-[#232F17]"
                  >
                    Cập nhật kiến thức đã lưu
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleOpenExistingArchive(pendingReanalysis.existingItem);
                      setPendingReanalysis(null);
                    }}
                    className="rounded-full border border-[#EBD8C3] bg-[#FFFDF9] px-3.5 py-1.5 font-bold text-[#5C412E] hover:bg-[#F9E5CC]/70 dark:border-[#523E33] dark:bg-[#2E231D] dark:text-[#E8D4C2]"
                  >
                    Giữ bản cũ
                  </button>
                </div>
              </div>
            )}

            {analysisResult && (
              <div className="space-y-5">
                {analysisResult.sentence ? (
                  <SentenceAnalyzerView
                    result={analysisResult}
                    archive={archive}
                    selectedMorphemeId={selectedMorpheme?.id ?? null}
                    selectedNodeId={selectedNode?.id ?? null}
                    onSelectMorpheme={(m) => {
                      setSelectedMorpheme(m);
                      setSelectedNode(null);
                    }}
                    onSelectNode={(n) => {
                      setSelectedNode(n);
                      setSelectedMorpheme(null);
                    }}
                    onClearSelection={() => {
                      setSelectedMorpheme(null);
                      setSelectedNode(null);
                    }}
                    onRequestSave={setSaveDraft}
                    onRequestBatchSave={setBatchDrafts}
                    onOpenExistingArchive={handleOpenExistingArchive}
                    onAnalyzeParagraphSentence={(txt) => void handleAnalyze(txt, { tier: 'structural' })}
                    onDeepAnalyzeAll={() => void handleDeepAnalyzeAll()}
                    onReanalyzeFresh={(txt) => void handleAnalyze(txt, { bypassCache: true, tier: 'deep' })}
                    onViewHistory={setHistoryItem}
                    isDeepAnalyzing={isDeepAnalyzing}
                    onSubTabChange={setSentenceSubTab}
                  />
                ) : analysisResult.wordDetail ? (
                  <WordAnalyzerView
                    result={analysisResult}
                    archive={archive}
                    onRequestSave={setSaveDraft}
                    onOpenExistingArchive={handleOpenExistingArchive}
                    onReanalyzeDeep={(txt) => void handleAnalyze(txt, { bypassCache: true, tier: 'deep' })}
                    onViewHistory={setHistoryItem}
                  />
                ) : analysisResult.grammarDetail ? (
                  <GrammarAnalyzerView
                    result={analysisResult}
                    archive={archive}
                    onRequestSave={setSaveDraft}
                    onOpenExistingArchive={handleOpenExistingArchive}
                    onPracticeGrammar={(item) => handleStartReview([item])}
                    onReanalyzeDeep={(txt) => void handleAnalyze(txt, { bypassCache: true, tier: 'deep' })}
                    onViewHistory={setHistoryItem}
                  />
                ) : analysisResult.comparisonDetail ? (
                  <ComparisonAnalyzerView
                    result={analysisResult}
                    archive={archive}
                    onRequestSave={setSaveDraft}
                    onOpenExistingArchive={handleOpenExistingArchive}
                  />
                ) : analysisResult.contentType === 'collection' ||
                  analysisResult.vocabularyList.length > 0 ||
                  analysisResult.grammarList.length > 0 ? (
                  <MultiItemAnalyzerView
                    result={analysisResult}
                    archive={archive}
                    onRequestSave={setSaveDraft}
                    onRequestBatchSave={setBatchDrafts}
                    onOpenExistingArchive={handleOpenExistingArchive}
                    onPracticeGrammar={(item) => handleStartReview([item])}
                    onReanalyzeDeep={(txt) => void handleAnalyze(txt, { bypassCache: true, tier: 'deep' })}
                  />
                ) : (
                  <div className="rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-6 text-sm leading-relaxed text-[#6B4F3E] shadow-[0_6px_24px_-10px_rgba(170,105,91,0.14)] dark:border-[#523E33] dark:bg-[#2E231D] dark:text-[#E8D4C2]">
                    <div className="mb-1.5 text-xs font-bold text-[#B84A24] dark:text-[#FFB76D]">
                      {analysisResult.contentTypeLabelVi}
                    </div>
                    <DoodleWavyDivider className="mb-3 h-2.5 w-28 text-[#EABD86]" />
                    <p>{analysisResult.generalExplanationVi || 'Chưa có giải thích chi tiết.'}</p>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {activeTab === 'archive' && (
          <ArchiveView
            archive={archive}
            streak={streak}
            onStartReview={handleStartReview}
            onOpenSavedItem={handleOpenExistingArchive}
            onEditItem={setEditingItem}
            onViewHistory={setHistoryItem}
            onDeleteItem={(id) => void handleDeleteArchiveItem(id)}
            onGoToAnalyzer={() => setActiveTab('analyzer')}
          />
        )}

        {activeTab === 'review' && (
          <ReviewView
            archive={archive}
            customQueue={reviewQueue}
            streak={streak}
            onChangeDailyGoal={handleChangeDailyGoal}
            onCompleteAttempt={handleCompleteReviewAttempt}
            onClearCustomQueue={() => setReviewQueue(null)}
            onGoToArchive={() => setActiveTab('archive')}
          />
        )}
      </main>

      {/* Interactive Detail Inspector Drawer (shown only for Word Table sub-tab; Tree View uses embedded detail panel) */}
      {sentenceSubTab === 'words' && (
        <InspectorDrawer
          morpheme={selectedMorpheme}
          syntaxNode={selectedNode}
          sentenceContext={
            analysisResult?.sentence
              ? {
                  original: analysisResult.sentence.original,
                  translationVi: analysisResult.sentence.naturalTranslationVi,
                }
              : undefined
          }
          archive={archive}
          onClose={() => {
            setSelectedMorpheme(null);
            setSelectedNode(null);
          }}
          onRequestSave={setSaveDraft}
          onOpenExistingArchive={handleOpenExistingArchive}
        />
      )}

      {/* Save Knowledge Modal */}
      {saveDraft && (
        <SaveKnowledgeModal
          draft={saveDraft}
          archive={archive}
          onClose={() => setSaveDraft(null)}
          onSaveNew={handleSaveNewItem}
          onAddExampleToExisting={handleAddExampleToExisting}
          onUpdateExistingSnapshot={handleUpdateExistingSnapshot}
          onViewExisting={handleOpenExistingArchive}
        />
      )}

      {/* Batch Save Modal */}
      {batchDrafts && (
        <BatchSaveModal
          drafts={batchDrafts}
          onClose={() => setBatchDrafts(null)}
          onBatchSave={handleBatchSaveItems}
        />
      )}

      {/* In-Place Archive Item Editor */}
      {editingItem && (
        <EditArchiveModal
          item={editingItem}
          onClose={() => setEditingItem(null)}
          onSaveEdit={handleEditArchiveItem}
        />
      )}

      {/* Knowledge Revision History Modal */}
      {historyItem && (
        <RevisionHistoryModal
          item={historyItem}
          onClose={() => setHistoryItem(null)}
          onRestore={handleRestoreRevision}
        />
      )}

      {/* Account, Sync & Data Backup Modal */}
      {showDataModal && (
        <DataPrivacyModal
          archive={archive}
          archiveCount={archive.length}
          user={user}
          localUnsyncedCount={localUnsyncedItems.length}
          isSyncing={isSyncing}
          onSignIn={() => void handleSignIn()}
          onSignOut={() => void handleSignOut()}
          onPushLocalToCloud={handlePushLocalToCloud}
          onClose={() => setShowDataModal(false)}
          onArchiveReplaced={(next) => {
            localSnapshotRef.current = next;
            setArchive(next);
            if (uid && next.length > 0) {
              void batchUpsertCloudArchiveItems(uid, next).catch(() => undefined);
            }
            showToast('Đã cập nhật dữ liệu cá nhân.');
          }}
        />
      )}

      {/* Help, Color Guide & Theme Modal */}
      {showHelp && (
        <HelpModal
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
          onClose={() => setShowHelp(false)}
        />
      )}

      {/* Cute Pill Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 z-50 max-w-[92vw] -translate-x-1/2 rounded-full border border-[#EABD86]/60 bg-[#4E3629] px-5 py-2.5 text-center text-xs font-bold text-[#FFFBF5] shadow-[0_10px_28px_-8px_rgba(78,54,41,0.38)] dark:border-[#EABD86]/40 dark:bg-[#F9E5CC] dark:text-[#4E3629]"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}
