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
  loadInitialArchive,
  replaceAllLocalArchive,
  saveArchiveItem,
} from './utils/archiveDb';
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
        const nextIds = new Set(cloudItems.map((it) => it.id));
        setCloudIds(nextIds);
        if (cloudItems.length > 0) {
          localSnapshotRef.current = cloudItems;
          setArchive(cloudItems);
          void replaceAllLocalArchive(cloudItems);
        }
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
    const base = cloudIds.size === 0 ? archive : [];
    return base.filter((item) => !cloudIds.has(item.id));
  }, [user, archive, cloudIds]);

  // Global Escape key closes modals/drawer in priority order
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (editingItem) {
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
  }, [editingItem, batchDrafts, saveDraft, showDataModal, showHelp, selectedMorpheme, selectedNode]);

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

  const handleAnalyze = async (overrideText?: string) => {
    const target = (overrideText ?? inputText).trim();
    if (!target) return;
    setAnalyzeError(null);
    setIsAnalyzing(true);
    setSelectedMorpheme(null);
    setSelectedNode(null);
    try {
      const resp = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: target }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Không thể phân tích nội dung.');
      }
      setAnalysisResult(data as AnalysisResult);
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
    void upsertCloudArchiveItem(uid, item).catch(() => {
      showToast('Đã lưu cục bộ (chưa đồng bộ được lên đám mây).');
    });
  };

  const handleSaveNewItem = async (item: ArchiveItem) => {
    await saveArchiveItem(item);
    setArchive((prev) => [item, ...prev.filter((x) => x.id !== item.id)]);
    syncItemToCloudIfSignedIn(item);
    showToast(`Đã lưu “${item.korean}” vào Kho lưu trữ.`);
  };

  const handleBatchSaveItems = async (items: ArchiveItem[]) => {
    if (items.length === 0) return;
    await batchSaveArchiveItems(items);
    const idSet = new Set(items.map((x) => x.id));
    setArchive((prev) => [...items, ...prev.filter((x) => !idSet.has(x.id))]);
    if (uid) {
      void batchUpsertCloudArchiveItems(uid, items).catch(() => {
        showToast('Đã lưu cục bộ (chưa đồng bộ được lên đám mây).');
      });
    }
    showToast(`Đã lưu nhanh ${items.length} kiến thức mới vào Kho lưu trữ.`);
  };

  const handleEditArchiveItem = async (updated: ArchiveItem) => {
    await saveArchiveItem(updated);
    setArchive((prev) =>
      prev.map((x) => (x.id === updated.id ? updated : x)).sort((a, b) => b.updatedAt - a.updatedAt)
    );
    syncItemToCloudIfSignedIn(updated);
    showToast(`Đã cập nhật “${updated.korean}”.`);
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
    setArchive((prev) => [updated, ...prev.filter((x) => x.id !== updated.id)]);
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
      meaningVi: draft.meaningVi || existing.meaningVi,
      meaningEn: draft.meaningEn || existing.meaningEn,
      pronunciation: draft.pronunciation || existing.pronunciation,
      explanationVi: draft.explanationVi || existing.explanationVi,
      topikLevel: draft.topikLevel || existing.topikLevel,
      topic: draft.topic || existing.topic,
      examples: mergedExamples,
      wordSnapshot: draft.wordSnapshot ?? existing.wordSnapshot,
      grammarSnapshot: draft.grammarSnapshot ?? existing.grammarSnapshot,
      sentenceSnapshot: draft.sentenceSnapshot ?? existing.sentenceSnapshot,
      comparisonSnapshot: draft.comparisonSnapshot ?? existing.comparisonSnapshot,
      notes: notes ? (existing.notes ? `${existing.notes}\n${notes}` : notes) : existing.notes,
      updatedAt: Date.now(),
    };
    await saveArchiveItem(updated);
    setArchive((prev) => [updated, ...prev.filter((x) => x.id !== updated.id)]);
    syncItemToCloudIfSignedIn(updated);
    showToast(`Đã cập nhật bản phân tích chi tiết cho “${existing.korean}”.`);
  };

  const handleDeleteArchiveItem = async (id: string) => {
    await deleteArchiveItem(id);
    setArchive((prev) => prev.filter((item) => item.id !== id));
    if (uid) {
      void deleteCloudArchiveItem(uid, id).catch(() => {
        showToast('Đã xóa cục bộ (chưa đồng bộ được thao tác xóa).');
      });
    }
    showToast('Đã xóa mục khỏi Kho lưu trữ.');
  };

  const handleOpenExistingArchive = (item: ArchiveItem) => {
    setSelectedMorpheme(null);
    setSelectedNode(null);

    if (item.category === 'sentence' && item.sentenceSnapshot) {
      setAnalysisResult(item.sentenceSnapshot);
      setInputText(item.sentenceSnapshot.inputRaw);
      setActiveTab('analyzer');
      showToast('Đã mở lại toàn bộ phân tích câu đã lưu.');
      return;
    }
    if (item.wordSnapshot) {
      setAnalysisResult({
        id: `reopen-${item.id}`,
        inputRaw: item.korean,
        detectedLanguage: 'Korean',
        contentType: item.category === 'phrase' ? 'phrase' : 'word',
        contentTypeLabelVi: item.category === 'phrase' ? 'Cụm từ & Thành ngữ' : 'Từ vựng (Word)',
        confidence: 'high',
        wordDetail: item.wordSnapshot,
        vocabularyList: [],
        grammarList: [],
        analyzedAt: item.updatedAt,
      });
      setInputText(item.korean);
      setActiveTab('analyzer');
      return;
    }
    if (item.grammarSnapshot) {
      setAnalysisResult({
        id: `reopen-${item.id}`,
        inputRaw: item.korean,
        detectedLanguage: 'Korean',
        contentType: 'grammar',
        contentTypeLabelVi: 'Ngữ pháp (Grammar)',
        confidence: 'high',
        grammarDetail: item.grammarSnapshot,
        vocabularyList: [],
        grammarList: [],
        analyzedAt: item.updatedAt,
      });
      setInputText(item.korean);
      setActiveTab('analyzer');
      return;
    }
    if (item.comparisonSnapshot) {
      setAnalysisResult({
        id: `reopen-${item.id}`,
        inputRaw: item.korean,
        detectedLanguage: 'Korean',
        contentType: 'comparison',
        contentTypeLabelVi: 'So sánh (Comparison)',
        confidence: 'high',
        comparisonDetail: item.comparisonSnapshot,
        vocabularyList: [],
        grammarList: [],
        analyzedAt: item.updatedAt,
      });
      setInputText(item.korean);
      setActiveTab('analyzer');
      return;
    }

    if (item.category === 'grammar') {
      setAnalysisResult({
        id: `reopen-${item.id}`,
        inputRaw: item.korean,
        detectedLanguage: 'Korean',
        contentType: 'grammar',
        contentTypeLabelVi: 'Ngữ pháp (Đã lưu)',
        confidence: 'high',
        grammarDetail: {
          id: item.id,
          name: item.title,
          pattern: item.dictionaryForm || item.korean,
          canonicalKey: item.canonicalKey,
          formula: item.dictionaryForm || item.korean,
          meaningVi: item.meaningVi,
          meaningEn: item.meaningEn || '',
          usageVi: item.explanationVi || item.notes || item.meaningVi,
          attachmentRulesVi: item.notes || 'Xem ví dụ minh họa bên dưới để nhớ cách kết hợp.',
          examples: item.examples,
          topikLevel: item.topikLevel,
          topic: item.topic,
        },
        vocabularyList: [],
        grammarList: [],
        analyzedAt: item.updatedAt,
      });
    } else if (item.category === 'comparison') {
      setAnalysisResult({
        id: `reopen-${item.id}`,
        inputRaw: item.korean,
        detectedLanguage: 'Korean',
        contentType: 'comparison',
        contentTypeLabelVi: 'So sánh (Đã lưu)',
        confidence: 'high',
        generalExplanationVi: item.explanationVi || item.meaningVi,
        vocabularyList: [],
        grammarList: [],
        analyzedAt: item.updatedAt,
      });
    } else {
      setAnalysisResult({
        id: `reopen-${item.id}`,
        inputRaw: item.korean,
        detectedLanguage: 'Korean',
        contentType: item.category === 'phrase' ? 'phrase' : item.category === 'sentence' ? 'sentence' : 'word',
        contentTypeLabelVi:
          item.category === 'phrase'
            ? 'Cụm từ & Thành ngữ (Đã lưu)'
            : item.category === 'sentence'
              ? 'Câu (Đã lưu)'
              : 'Từ vựng (Đã lưu)',
        confidence: 'high',
        wordDetail: {
          id: item.id,
          word: item.korean,
          dictionaryForm: item.dictionaryForm || item.korean,
          canonicalKey: item.canonicalKey,
          romanization: item.romanization || '',
          pronunciation: item.pronunciation,
          pos: 'unknown',
          posLabelVi:
            item.category === 'phrase'
              ? 'Cụm từ / Thành ngữ'
              : item.category === 'sentence'
                ? 'Câu đã lưu'
                : 'Từ vựng',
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
                    onAnalyzeParagraphSentence={(txt) => void handleAnalyze(txt)}
                    onDeepAnalyzeAll={() => void handleDeepAnalyzeAll()}
                    isDeepAnalyzing={isDeepAnalyzing}
                    onSubTabChange={setSentenceSubTab}
                  />
                ) : analysisResult.wordDetail ? (
                  <WordAnalyzerView
                    result={analysisResult}
                    archive={archive}
                    onRequestSave={setSaveDraft}
                    onOpenExistingArchive={handleOpenExistingArchive}
                    onReanalyzeDeep={(txt) => void handleAnalyze(txt)}
                  />
                ) : analysisResult.grammarDetail ? (
                  <GrammarAnalyzerView
                    result={analysisResult}
                    archive={archive}
                    onRequestSave={setSaveDraft}
                    onOpenExistingArchive={handleOpenExistingArchive}
                    onPracticeGrammar={(item) => handleStartReview([item])}
                    onReanalyzeDeep={(txt) => void handleAnalyze(txt)}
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
                    onReanalyzeDeep={(txt) => void handleAnalyze(txt)}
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

      {/* Account, Sync & Data Backup Modal */}
      {showDataModal && (
        <DataPrivacyModal
          archiveCount={archive.length}
          user={user}
          localUnsyncedCount={localUnsyncedItems.length}
          isSyncing={isSyncing}
          onSignIn={() => void handleSignIn()}
          onSignOut={() => void handleSignOut()}
          onPushLocalToCloud={handlePushLocalToCloud}
          onClose={() => setShowDataModal(false)}
          onArchiveReplaced={(next) => {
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
