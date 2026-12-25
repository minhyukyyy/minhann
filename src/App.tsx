import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  ActiveTab,
  AnalysisResult,
  AnalyzerSubTab,
  ArchiveItem,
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
  saveCachedAnalysis,
} from './utils/archiveDb';
import {
  ANALYSIS_PROMPT_VERSION,
  ANALYSIS_SCHEMA_VERSION,
  buildAnalysisCacheKey,
  buildAutoArchiveItemFromDraft,
  buildCanonicalKey,
  DuplicateStatus,
  findArchiveDuplicate,
  lookupArchiveKnowledge,
  mergeDeduplicatedExamples,
  normalizeArchiveItem,
  resolveLinkedSentenceKnowledge,
  sanitizeSnapshotsForCategory,
} from './utils/archiveMatch';
import {
  classifyInputKind,
  ClausePartInput,
  mergeClauseAnalyses,
  SAFE_TOTAL_TEXT_LIMIT,
  SINGLE_TURN_CLAUSE_LIMIT,
  splitParagraphSentences,
  splitSentenceIntoClauses,
  validateStructuralResult,
} from './utils/longTextProcessor';
import { mergeLocalAndCloudArchive } from './utils/syncMerge';
import { createInitialSRS, isDueForReview } from './utils/srs';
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
import { BatchSaveModal, type BatchSaveSummary } from './components/BatchSaveModal';
import { EditArchiveModal } from './components/EditArchiveModal';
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
  const [duplicatePrompt, setDuplicatePrompt] = useState<{
    draft: SaveModalDraft;
    duplicate: Exclude<DuplicateStatus, { state: 'none' }>;
  } | null>(null);
  const [batchDrafts, setBatchDrafts] = useState<SaveModalDraft[] | null>(null);
  const [editingItem, setEditingItem] = useState<ArchiveItem | null>(null);
  const [analyzeProgress, setAnalyzeProgress] = useState<string | null>(null);
  const lastClausePartsRef = useRef<{ original: string; parts: ClausePartInput[] } | null>(null);
  const [pendingReanalysis, setPendingReanalysis] = useState<{
    existingItem: ArchiveItem;
    newResult: AnalysisResult;
  } | null>(null);
  const [showReanalysisDiff, setShowReanalysisDiff] = useState(true);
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
      if (editingItem) {
        setEditingItem(null);
      } else if (batchDrafts) {
        setBatchDrafts(null);
      } else if (duplicatePrompt) {
        setDuplicatePrompt(null);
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
  }, [editingItem, batchDrafts, duplicatePrompt, showDataModal, showHelp, selectedMorpheme, selectedNode]);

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

  const applyArchiveReuse = (raw: AnalysisResult): AnalysisResult => {
    const resolved = resolveLinkedSentenceKnowledge(raw, archive);
    return resolved.result;
  };

  const fetchSingleClause = async (
    clauseText: string,
    fullSentenceContext: string,
    clauseIndex: number,
    totalClauses: number
  ): Promise<AnalysisResult> => {
    const resp = await fetch('/api/analyze-clause', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clause: clauseText,
        fullSentenceContext,
        clauseIndex,
        totalClauses,
      }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data.error || 'Không thể phân tích mệnh đề này.');
    }
    return data as AnalysisResult;
  };

  const runLongSentenceByClauses = async (
    targetSentence: string,
    existingParts?: ClausePartInput[]
  ): Promise<AnalysisResult> => {
    const clauses =
      existingParts?.map((p) => p.clause) ??
      splitSentenceIntoClauses(targetSentence, SINGLE_TURN_CLAUSE_LIMIT, 0);

    const parts: ClausePartInput[] = [];
    for (let i = 0; i < clauses.length; i++) {
      const prev = existingParts?.[i];
      if (prev?.result?.sentence && !prev.error) {
        parts.push(prev);
        continue;
      }
      const clause = clauses[i];
      setAnalyzeProgress(`Đang phân tích mệnh đề ${i + 1}/${clauses.length}...`);
      try {
        const res = await fetchSingleClause(clause.original, targetSentence, i, clauses.length);
        parts.push({ clause, result: res });
      } catch (err) {
        parts.push({
          clause,
          error: err instanceof Error ? err.message : 'Lỗi phân tích mệnh đề.',
        });
      }
    }

    lastClausePartsRef.current = { original: targetSentence, parts };
    return mergeClauseAnalyses(targetSentence, parts);
  };

  const handleRetryFailedClauses = async () => {
    const ctx = lastClausePartsRef.current;
    if (!ctx) return;
    setIsAnalyzing(true);
    setAnalyzeError(null);
    try {
      const merged = await runLongSentenceByClauses(ctx.original, ctx.parts);
      const reused = applyArchiveReuse(merged);
      const check = validateStructuralResult(reused, ctx.original);
      if (check.valid) {
        const cacheKey = buildAnalysisCacheKey({
          canonicalKey: buildCanonicalKey('sentence', ctx.original),
          category: 'structural',
          promptVersion: ANALYSIS_PROMPT_VERSION,
          schemaVersion: ANALYSIS_SCHEMA_VERSION,
        });
        void saveCachedAnalysis({
          cacheKey,
          canonicalKey: buildCanonicalKey('sentence', ctx.original),
          category: 'structural',
          senseId: 'default',
          promptVersion: ANALYSIS_PROMPT_VERSION,
          schemaVersion: ANALYSIS_SCHEMA_VERSION,
          result: reused,
        });
        showToast('Đã hoàn tất toàn bộ các mệnh đề bị lỗi.');
      } else {
        showToast(`Vẫn còn ${merged.failedClauses?.length ?? 0} mệnh đề lỗi.`);
      }
      setAnalysisResult(reused);
    } catch (err) {
      setAnalyzeError(err instanceof Error ? err.message : 'Không thể thử lại mệnh đề lỗi.');
    } finally {
      setAnalyzeProgress(null);
      setIsAnalyzing(false);
    }
  };

  const handleAnalyze = async (
    overrideText?: string,
    options?: { bypassCache?: boolean; tier?: 'structural' | 'deep' }
  ) => {
    const target = (overrideText ?? inputText).trim();
    if (!target) return;

    if (target.length > SAFE_TOTAL_TEXT_LIMIT) {
      setAnalyzeError(
        `Nội dung vượt quá giới hạn an toàn ${SAFE_TOTAL_TEXT_LIMIT.toLocaleString('vi-VN')} ký tự. Vui lòng tách thành từng đoạn ngắn hơn để không bỏ sót câu.`
      );
      return;
    }

    const inputKind = classifyInputKind(target);
    const isComplexOrLong = inputKind === 'long_complex_sentence' || inputKind === 'paragraph';
    const looksLikeSentence =
      inputKind !== 'word_or_phrase' || target.includes(' ') || target.includes('\n');
    const useTier1 =
      options?.tier === 'structural' || (options?.tier !== 'deep' && looksLikeSentence);
    const cacheCategory: 'structural' | 'sentence' | 'vocabulary' = useTier1
      ? 'structural'
      : looksLikeSentence
        ? 'sentence'
        : 'vocabulary';
    const cacheKey = buildAnalysisCacheKey({
      canonicalKey: buildCanonicalKey(
        useTier1 ? 'sentence' : looksLikeSentence ? 'sentence' : 'vocabulary',
        target
      ),
      category: cacheCategory,
      promptVersion: ANALYSIS_PROMPT_VERSION,
      schemaVersion: ANALYSIS_SCHEMA_VERSION,
    });

    setAnalyzeError(null);
    setSelectedMorpheme(null);
    setSelectedNode(null);
    lastClausePartsRef.current = null;

    if (options?.bypassCache) {
      await invalidateCachedAnalysis(cacheKey);
    } else {
      const cached = await getCachedAnalysis(cacheKey);
      if (cached?.result && !cached.result.isPartial) {
        const reused = applyArchiveReuse(cached.result);
        setAnalysisResult(reused);
        setInputText(target);
        setActiveTab('analyzer');
        showToast('Đã tải từ bộ nhớ đệm (không tốn lượt AI).');
        return;
      }
    }

    setIsAnalyzing(true);
    setAnalyzeProgress(null);
    try {
      let freshRaw: AnalysisResult;

      if (useTier1 && inputKind === 'long_complex_sentence') {
        freshRaw = await runLongSentenceByClauses(target);
      } else if (useTier1 && inputKind === 'paragraph' && target.length > 1200) {
        const spans = splitParagraphSentences(target);
        const paragraphSentences: NonNullable<AnalysisResult['paragraphSentences']> = [];
        let firstSentenceRes: AnalysisResult | null = null;
        for (let i = 0; i < spans.length; i++) {
          const sp = spans[i];
          setAnalyzeProgress(`Đang phân tích câu ${i + 1}/${spans.length} trong đoạn văn...`);
          const res =
            sp.original.length > SINGLE_TURN_CLAUSE_LIMIT
              ? await runLongSentenceByClauses(sp.original)
              : await fetchSingleClause(sp.original, sp.original, 0, 1);
          if (!firstSentenceRes) firstSentenceRes = res;
          paragraphSentences.push({
            original: sp.original,
            translationVi: res.sentence?.naturalTranslationVi || '',
            romanization: '',
            topikLevel: res.sentence?.topikLevel || 1,
            startOffset: sp.startOffset,
            endOffset: sp.endOffset,
            sentenceResult: res,
          });
        }
        freshRaw = {
          ...(firstSentenceRes ?? {
            id: `an-para-${Date.now()}`,
            inputRaw: target,
            detectedLanguage: 'Korean',
            vocabularyList: [],
            grammarList: [],
            analyzedAt: Date.now(),
          }),
          inputRaw: target,
          contentType: 'paragraph',
          contentTypeLabelVi: `Đoạn văn (${spans.length} câu)`,
          confidence: 'high',
          paragraphSentences,
          tier: 'structural',
          deepAnalyzed: false,
        };
      } else {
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
        freshRaw = data as AnalysisResult;
        if (isComplexOrLong && freshRaw.sentence && !freshRaw.clauses) {
          freshRaw.clauses = [
            {
              id: 'clause-1',
              startOffset: 0,
              endOffset: target.length,
              original: freshRaw.sentence.original,
              status: 'ok',
            },
          ];
        }
      }

      const freshResult = applyArchiveReuse(freshRaw);
      const validation = validateStructuralResult(freshResult, target);

      // NEVER cache partial or structurally invalid results!
      if (validation.valid && !freshResult.isPartial) {
        void saveCachedAnalysis({
          cacheKey,
          canonicalKey: buildCanonicalKey(useTier1 ? 'sentence' : 'vocabulary', target),
          category: cacheCategory,
          senseId: 'default',
          promptVersion: ANALYSIS_PROMPT_VERSION,
          schemaVersion: ANALYSIS_SCHEMA_VERSION,
          result: freshResult,
        });
      }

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
        setPendingReanalysis(match ? { existingItem: match, newResult: freshResult } : null);
      } else {
        setPendingReanalysis(null);
      }

      setAnalysisResult(freshResult);
      setInputText(target);
      setActiveTab('analyzer');
    } catch (err) {
      setAnalyzeError(err instanceof Error ? err.message : 'Đã xảy ra lỗi kết nối máy chủ.');
    } finally {
      setAnalyzeProgress(null);
      setIsAnalyzing(false);
    }
  };

  const handleLoadSample = (text: string) => {
    setInputText(text);
    setAnalyzeError(null);
    setSelectedMorpheme(null);
    setSelectedNode(null);

    if (text === SEED_SENTENCE_ANALYSIS.inputRaw) {
      setAnalysisResult(resolveLinkedSentenceKnowledge(SEED_SENTENCE_ANALYSIS, archive).result);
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

    // Filter out items already deeply analyzed in the Archive (never waste AI!)
    const missingWords = analysisResult.vocabularyList
      .filter((w) => {
        const lookup = lookupArchiveKnowledge(archive, {
          category: 'vocabulary',
          form: w.dictionaryForm || w.word,
          meaningVi: w.meaningInContextVi || w.meaningVi,
        });
        return lookup.status !== 'saved_deep';
      })
      .map((w) => w.dictionaryForm || w.word)
      .filter(Boolean);

    const missingGrammars = analysisResult.grammarList
      .filter((g) => {
        const lookup = lookupArchiveKnowledge(archive, {
          category: 'grammar',
          form: g.canonicalPattern || g.pattern,
          meaningVi: g.meaningVi,
        });
        return lookup.status !== 'saved_deep';
      })
      .map((g) => g.pattern)
      .filter(Boolean);

    if (missingWords.length === 0 && missingGrammars.length === 0) {
      const reused = applyArchiveReuse({ ...analysisResult, deepAnalyzed: true });
      setAnalysisResult(reused);
      showToast('Tất cả từ vựng và ngữ pháp đã có phân tích sâu trong Kho (0 lượt AI).');
      return;
    }

    setIsDeepAnalyzing(true);
    setAnalyzeError(null);
    try {
      const resp = await fetch('/api/analyze-deep-batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          words: missingWords,
          grammars: missingGrammars,
          sentenceContext: analysisResult.sentence.original,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Không thể phân tích chi tiết toàn bộ mục.');
      }

      const incomingVocabMap = new Map<string, (typeof analysisResult.vocabularyList)[number]>();
      for (const v of Array.isArray(data.vocabularyList) ? data.vocabularyList : []) {
        incomingVocabMap.set(buildCanonicalKey('vocabulary', v.dictionaryForm || v.word), v);
      }
      const incomingGrammarMap = new Map<string, (typeof analysisResult.grammarList)[number]>();
      for (const g of Array.isArray(data.grammarList) ? data.grammarList : []) {
        incomingGrammarMap.set(buildCanonicalKey('grammar', g.canonicalPattern || g.pattern), g);
      }

      const nextVocab = analysisResult.vocabularyList.map((w) => {
        const k = buildCanonicalKey('vocabulary', w.dictionaryForm || w.word);
        return incomingVocabMap.get(k) ?? w;
      });
      const nextGrammar = analysisResult.grammarList.map((g) => {
        const k = buildCanonicalKey('grammar', g.canonicalPattern || g.pattern);
        return incomingGrammarMap.get(k) ?? g;
      });

      setAnalysisResult((prev) =>
        prev
          ? applyArchiveReuse({
              ...prev,
              vocabularyList: nextVocab,
              grammarList: nextGrammar,
              deepAnalyzed: true,
            })
          : prev
      );
      showToast(
        `Đã phân tích sâu ${missingWords.length} từ & ${missingGrammars.length} ngữ pháp còn thiếu.`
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

  const handleSaveNewItem = async (rawItem: ArchiveItem) => {
    const item = normalizeArchiveItem(rawItem);
    await saveArchiveItem(item);
    localSnapshotRef.current = [
      item,
      ...localSnapshotRef.current.filter((x) => x.id !== item.id),
    ];
    setArchive(localSnapshotRef.current);
    syncItemToCloudIfSignedIn(item);
    showToast(`Đã lưu ${item.dictionaryForm || item.korean} vào Kho lưu trữ.`);
  };

  /**
   * Direct-save entrypoint:
   * - Brand-new item -> save immediately with auto-classified metadata & Toast (NO popup!)
   * - Duplicate or homonym -> open compact SaveKnowledgeModal ONLY for resolution
   */
  const handleRequestSave = (draft: SaveModalDraft) => {
    const dup = findArchiveDuplicate(archive, {
      category: draft.category,
      dictionaryForm: draft.dictionaryForm || draft.korean,
      korean: draft.korean,
      meaningVi: draft.meaningVi,
      senseId: draft.senseId,
      examples: draft.examples,
    });

    if (dup.state === 'none') {
      const now = Date.now();
      const autoItem = buildAutoArchiveItemFromDraft(draft, createInitialSRS(now, true), {
        timestamp: now,
        archiveForLinks: archive,
      });
      void handleSaveNewItem(autoItem);
      return;
    }

    setDuplicatePrompt({ draft, duplicate: dup });
  };

  const handleSaveAsSeparateSense = async (draft: SaveModalDraft) => {
    const now = Date.now();
    const autoItem = buildAutoArchiveItemFromDraft(draft, createInitialSRS(now, true), {
      timestamp: now,
      senseId: `sense-${now}`,
      archiveForLinks: archive,
    });
    await handleSaveNewItem(autoItem);
  };

  const handleBatchSaveItems = async (rawItems: ArchiveItem[], summary?: BatchSaveSummary) => {
    if (rawItems.length === 0) return;
    const prepared = rawItems.map((raw) => normalizeArchiveItem(raw));

    await batchSaveArchiveItems(prepared);
    const idSet = new Set(prepared.map((x) => x.id));
    localSnapshotRef.current = [
      ...prepared,
      ...localSnapshotRef.current.filter((x) => !idSet.has(x.id)),
    ];
    setArchive(localSnapshotRef.current);
    if (uid) {
      void batchUpsertCloudArchiveItems(uid, prepared).catch(() => {
        for (const it of prepared) void enqueueSyncOutbox(it.id, 'upsert');
        showToast('Đã lưu cục bộ (chưa đồng bộ được lên đám mây).');
      });
    }
    if (summary) {
      const parts = [`Đã lưu ${summary.savedCount} mục mới`];
      if (summary.skippedCount > 0) parts.push(`bỏ qua ${summary.skippedCount}`);
      if (summary.homonymCount > 0) parts.push(`${summary.homonymCount} khác nghĩa cần xử lý riêng`);
      showToast(`${parts.join(', ')}.`);
    } else {
      showToast(`Đã lưu ${prepared.length} kiến thức mới vào Kho lưu trữ.`);
    }
  };

  const handleEditArchiveItem = async (rawUpdated: ArchiveItem) => {
    const updated = normalizeArchiveItem({
      ...rawUpdated,
      updatedAt: Date.now(),
    });
    await saveArchiveItem(updated);
    localSnapshotRef.current = localSnapshotRef.current
      .map((x) => (x.id === updated.id ? updated : x))
      .sort((a, b) => b.updatedAt - a.updatedAt);
    setArchive(localSnapshotRef.current);
    syncItemToCloudIfSignedIn(updated);
    showToast(`Đã cập nhật “${updated.korean}”.`);
  };

  const handleAddExampleToExisting = async (existingId: string, draft: SaveModalDraft) => {
    const existing = archive.find((item) => item.id === existingId);
    if (!existing) return;
    const mergedExamples = mergeDeduplicatedExamples(existing.examples, draft.examples);
    const updated: ArchiveItem = {
      ...existing,
      examples: mergedExamples,
      updatedAt: Date.now(),
    };
    await saveArchiveItem(updated);
    localSnapshotRef.current = [
      updated,
      ...localSnapshotRef.current.filter((x) => x.id !== updated.id),
    ];
    setArchive(localSnapshotRef.current);
    syncItemToCloudIfSignedIn(updated);
    showToast(`Đã thêm ví dụ mới vào “${existing.korean}”.`);
  };

  /**
   * Overwrites the current snapshot cleanly (no Revision History).
   * Strictly preserves id, createdAt, srs, folder, tags, importance, notes.
   * Deduplicates & merges examples by default.
   */
  const handleUpdateExistingSnapshot = async (existingId: string, draft: SaveModalDraft) => {
    const existing = archive.find((item) => item.id === existingId);
    if (!existing) return;

    const nextCategory = draft.category || existing.category;
    const nextDictionaryForm = draft.dictionaryForm || existing.dictionaryForm;
    const nextKorean = draft.korean || existing.korean;
    const cleanSnapshots = sanitizeSnapshotsForCategory(nextCategory, {
      wordSnapshot: draft.wordSnapshot,
      grammarSnapshot: draft.grammarSnapshot,
      sentenceSnapshot: draft.sentenceSnapshot,
      comparisonSnapshot: draft.comparisonSnapshot,
    });
    const nextExamples = mergeDeduplicatedExamples(existing.examples, draft.examples);

    const updated = normalizeArchiveItem({
      id: existing.id,
      createdAt: existing.createdAt,
      srs: existing.srs,
      folder: existing.folder,
      tags: existing.tags,
      importance: existing.importance,
      notes: existing.notes,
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
      updatedAt: Date.now(),
    });

    await saveArchiveItem(updated);
    localSnapshotRef.current = [
      updated,
      ...localSnapshotRef.current.filter((x) => x.id !== updated.id),
    ];
    setArchive(localSnapshotRef.current);
    syncItemToCloudIfSignedIn(updated);
    setPendingReanalysis(null);
    showToast(`Đã cập nhật “${updated.korean}” trong Kho lưu trữ.`);
  };

  const handleConfirmPendingReanalysis = async () => {
    if (!pendingReanalysis) return;
    const { existingItem, newResult } = pendingReanalysis;
    if (existingItem.category === 'sentence' && newResult.sentence) {
      await handleUpdateExistingSnapshot(existingItem.id, {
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
        examples: [
          { korean: newResult.sentence.original, vietnamese: newResult.sentence.naturalTranslationVi },
        ],
        sentenceSnapshot: newResult,
      });
    } else if (
      (existingItem.category === 'vocabulary' || existingItem.category === 'phrase') &&
      newResult.wordDetail
    ) {
      const w = newResult.wordDetail;
      await handleUpdateExistingSnapshot(existingItem.id, {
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
      });
    } else if (existingItem.category === 'grammar' && newResult.grammarDetail) {
      const g = newResult.grammarDetail;
      await handleUpdateExistingSnapshot(existingItem.id, {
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
      });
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
          // Dynamically resolve vocabulary & grammar from canonical Archive entries
          const resolved = resolveLinkedSentenceKnowledge(item.sentenceSnapshot, archive);
          setAnalysisResult(resolved.result);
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

            {analyzeProgress && (
              <div className="mb-4 rounded-2xl border border-[#ADCCD1]/70 bg-[#C8E4E8]/40 px-4 py-2.5 text-xs font-bold text-[#2D4F5C] dark:border-[#6C909E]/50 dark:bg-[#6C909E]/20 dark:text-[#C8E4E8]">
                {analyzeProgress}
              </div>
            )}

            {pendingReanalysis && (() => {
              const ex = pendingReanalysis.existingItem;
              const nr = pendingReanalysis.newResult;
              const nextMeaning =
                nr.sentence?.naturalTranslationVi ||
                nr.wordDetail?.meaningVi ||
                nr.grammarDetail?.meaningVi ||
                ex.meaningVi;
              const nextLevel =
                nr.sentence?.topikLevel ||
                nr.wordDetail?.topikLevel ||
                nr.grammarDetail?.topikLevel ||
                ex.topikLevel;
              const nextNote =
                nr.sentence?.notesVi ||
                nr.wordDetail?.detailedExplanationVi ||
                nr.grammarDetail?.usageVi ||
                '';
              return (
                <div className="mb-4 rounded-3xl border border-[#EAAF3E]/65 bg-[#FFDB7B]/35 px-5 py-3.5 text-xs dark:border-[#FFDB7B]/45 dark:bg-[#EAAF3E]/20">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="font-bold text-[#5C3A06] dark:text-[#FFE099]">
                      Đã có kết quả phân tích mới cho “{ex.korean}” (bản đã lưu vẫn được giữ nguyên cho đến khi bạn xác nhận).
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowReanalysisDiff((v) => !v)}
                        className="rounded-full border border-[#EAAF3E]/60 bg-[#FFFDF9]/80 px-3 py-1.5 font-bold text-[#5C3A06] hover:bg-[#FFFDF9] dark:border-[#FFDB7B]/40 dark:bg-[#2E231D] dark:text-[#FFE099]"
                      >
                        {showReanalysisDiff ? 'Ẩn so sánh' : 'So sánh trước / sau'}
                      </button>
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
                          handleOpenExistingArchive(ex);
                          setPendingReanalysis(null);
                        }}
                        className="rounded-full border border-[#EBD8C3] bg-[#FFFDF9] px-3.5 py-1.5 font-bold text-[#5C412E] hover:bg-[#F9E5CC]/70 dark:border-[#523E33] dark:bg-[#2E231D] dark:text-[#E8D4C2]"
                      >
                        Hủy (Giữ bản cũ)
                      </button>
                    </div>
                  </div>
                  {showReanalysisDiff && (
                    <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                      <div className="rounded-2xl border border-[#EBD8C3] bg-[#FFFDF9]/90 p-3 dark:border-[#523E33] dark:bg-[#2E231D]">
                        <div className="text-[11px] font-extrabold text-[#8C6B59] dark:text-[#C9B09A]">
                          Bản đang lưu · TOPIK {ex.topikLevel || 1}
                        </div>
                        <p className="mt-1 font-semibold text-[#4E3629] dark:text-[#FDF3E7]">
                          {ex.meaningVi || 'Chưa có nghĩa'}
                        </p>
                        {ex.explanationVi && (
                          <p className="mt-1 line-clamp-2 text-[11px] text-[#6B4F3E] dark:text-[#E8D4C2]">
                            {ex.explanationVi}
                          </p>
                        )}
                      </div>
                      <div className="rounded-2xl border border-[#9FAF64]/60 bg-[#B2D0B5]/25 p-3 dark:border-[#B2D0B5]/40 dark:bg-[#9FAF64]/15">
                        <div className="text-[11px] font-extrabold text-[#315236] dark:text-[#D4E69E]">
                          Bản phân tích mới · TOPIK {nextLevel || 1}
                        </div>
                        <p className="mt-1 font-semibold text-[#4E3629] dark:text-[#FDF3E7]">
                          {nextMeaning || 'Chưa có nghĩa'}
                        </p>
                        {nextNote && (
                          <p className="mt-1 line-clamp-2 text-[11px] text-[#4E3629]/85 dark:text-[#E8D4C2]">
                            {nextNote}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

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
                    onRequestSave={handleRequestSave}
                    onRequestBatchSave={setBatchDrafts}
                    onOpenExistingArchive={handleOpenExistingArchive}
                    onAnalyzeParagraphSentence={(txt) => void handleAnalyze(txt, { tier: 'structural' })}
                    onDeepAnalyzeAll={() => void handleDeepAnalyzeAll()}
                    onReanalyzeFresh={(txt) => void handleAnalyze(txt, { bypassCache: true, tier: 'deep' })}
                    onRetryFailedClauses={() => void handleRetryFailedClauses()}
                    isDeepAnalyzing={isDeepAnalyzing}
                    onSubTabChange={setSentenceSubTab}
                  />
                ) : analysisResult.wordDetail ? (
                  <WordAnalyzerView
                    result={analysisResult}
                    archive={archive}
                    onRequestSave={handleRequestSave}
                    onOpenExistingArchive={handleOpenExistingArchive}
                    onReanalyzeDeep={(txt) => void handleAnalyze(txt, { bypassCache: true, tier: 'deep' })}
                  />
                ) : analysisResult.grammarDetail ? (
                  <GrammarAnalyzerView
                    result={analysisResult}
                    archive={archive}
                    onRequestSave={handleRequestSave}
                    onOpenExistingArchive={handleOpenExistingArchive}
                    onPracticeGrammar={(item) => handleStartReview([item])}
                    onReanalyzeDeep={(txt) => void handleAnalyze(txt, { bypassCache: true, tier: 'deep' })}
                  />
                ) : analysisResult.comparisonDetail ? (
                  <ComparisonAnalyzerView
                    result={analysisResult}
                    archive={archive}
                    onRequestSave={handleRequestSave}
                    onOpenExistingArchive={handleOpenExistingArchive}
                  />
                ) : Array.isArray(analysisResult.paragraphSentences) &&
                  analysisResult.paragraphSentences.length > 0 ? (() => {
                  const safeParagraphSentences = (analysisResult.paragraphSentences as unknown[])
                    .map((ps: unknown) => {
                      if (typeof ps === 'string') {
                        const text = ps.trim();
                        return text ? { original: text, translationVi: '' } : null;
                      }
                      if (!ps || typeof ps !== 'object') return null;
                      const rawObj = ps as Record<string, unknown>;
                      const orig = [rawObj.original, rawObj.sentence, rawObj.text, rawObj.korean].find(
                        (v): v is string => typeof v === 'string' && v.trim().length > 0
                      );
                      if (!orig) return null;
                      return {
                        original: orig.trim(),
                        translationVi:
                          typeof rawObj.translationVi === 'string'
                            ? rawObj.translationVi
                            : typeof rawObj.naturalTranslationVi === 'string'
                              ? rawObj.naturalTranslationVi
                              : '',
                      };
                    })
                    .filter((item): item is { original: string; translationVi: string } => item !== null);

                  if (safeParagraphSentences.length === 0) {
                    return (
                      <div className="rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-6 text-sm leading-relaxed text-[#6B4F3E] shadow-[0_6px_24px_-10px_rgba(170,105,91,0.14)] dark:border-[#523E33] dark:bg-[#2E231D] dark:text-[#E8D4C2]">
                        <div className="mb-1.5 text-xs font-bold text-[#B84A24] dark:text-[#FFB76D]">
                          {analysisResult.contentTypeLabelVi}
                        </div>
                        <DoodleWavyDivider className="mb-3 h-2.5 w-28 text-[#EABD86]" />
                        <p>{analysisResult.generalExplanationVi || analysisResult.inputRaw || 'Chưa có giải thích chi tiết.'}</p>
                      </div>
                    );
                  }

                  return (
                    <div className="rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-6 shadow-[0_6px_24px_-10px_rgba(170,105,91,0.14)] dark:border-[#523E33] dark:bg-[#2E231D]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-extrabold text-[#B84A24] dark:text-[#FFB76D]">
                          {analysisResult.contentTypeLabelVi || `Đoạn văn (${safeParagraphSentences.length} câu)`}
                        </div>
                        <span className="rounded-full bg-[#F9E5CC]/70 px-2.5 py-0.5 text-[11px] font-bold text-[#5C412E] dark:bg-[#3A2C24] dark:text-[#E8D4C2]">
                          {safeParagraphSentences.length} câu
                        </span>
                      </div>
                      <DoodleWavyDivider className="my-2.5 h-2.5 w-28 text-[#EABD86]" />
                      <p className="font-korean text-base leading-relaxed font-semibold text-[#4E3629] dark:text-[#FDF3E7]">
                        {analysisResult.inputRaw}
                      </p>
                      {analysisResult.generalExplanationVi && (
                        <p className="mt-2 text-xs leading-relaxed text-[#6B4F3E] dark:text-[#E8D4C2]">
                          {analysisResult.generalExplanationVi}
                        </p>
                      )}
                      <div className="mt-4 space-y-2.5">
                        {safeParagraphSentences.map((ps, idx) => (
                          <div
                            key={`${idx}-${ps.original.slice(0, 12)}`}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EBD8C3] bg-[#FFFBF5] p-3.5 dark:border-[#523E33] dark:bg-[#3A2C24]"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="font-korean text-sm font-bold text-[#4E3629] dark:text-[#FDF3E7]">
                                {idx + 1}. {ps.original}
                              </div>
                              {ps.translationVi && (
                                <p className="mt-1 text-xs text-[#6B4F3E] dark:text-[#E8D4C2]">
                                  {ps.translationVi}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleAnalyze(ps.original, { tier: 'structural' })}
                              className="shrink-0 rounded-full border border-[#ADCCD1] bg-[#C8E4E8]/45 px-3.5 py-1.5 text-xs font-bold text-[#2D4F5C] hover:bg-[#C8E4E8]/75 dark:border-[#6C909E]/50 dark:bg-[#6C909E]/25 dark:text-[#C8E4E8]"
                            >
                              Phân tích cấu trúc đầy đủ
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })() : analysisResult.contentType === 'collection' ||
                  analysisResult.vocabularyList.length > 0 ||
                  analysisResult.grammarList.length > 0 ? (
                  <MultiItemAnalyzerView
                    result={analysisResult}
                    archive={archive}
                    onRequestSave={handleRequestSave}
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
          onRequestSave={handleRequestSave}
          onOpenExistingArchive={handleOpenExistingArchive}
        />
      )}

      {/* Duplicate / Homonym-only compact modal */}
      {duplicatePrompt && (
        <SaveKnowledgeModal
          draft={duplicatePrompt.draft}
          duplicate={duplicatePrompt.duplicate}
          onClose={() => setDuplicatePrompt(null)}
          onSaveAsSeparateSense={handleSaveAsSeparateSense}
          onAddExampleToExisting={handleAddExampleToExisting}
          onUpdateExistingSnapshot={handleUpdateExistingSnapshot}
          onViewExisting={handleOpenExistingArchive}
        />
      )}

      {/* Simplified Batch Save Modal */}
      {batchDrafts && (
        <BatchSaveModal
          drafts={batchDrafts}
          archive={archive}
          onClose={() => setBatchDrafts(null)}
          onBatchSave={handleBatchSaveItems}
          onHandleDuplicate={handleRequestSave}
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
