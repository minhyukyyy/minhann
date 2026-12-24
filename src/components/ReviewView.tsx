import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Eye, Flame, HelpCircle, History, Loader2, RotateCcw, Volume2, XCircle } from 'lucide-react';
import { ArchiveItem, ReviewAttempt, ReviewRating } from '../types/hangul';
import { getReviewHistory } from '../utils/archiveDb';
import { buildReviewSession } from '../utils/exercises';
import { calculateNextSRS, formatIntervalLabelVi, isDueForReview, previewNextIntervals } from '../utils/srs';
import { DAILY_GOAL_OPTIONS, StreakState } from '../utils/streak';
import { speakKorean } from '../utils/tts';
import { DoodleBlobCluster, DoodleFlower, DoodleSageCloud, DoodleSparkle } from './DoodleIcons';

interface ReviewViewProps {
  archive: ArchiveItem[];
  customQueue: ArchiveItem[] | null;
  streak: StreakState;
  onChangeDailyGoal: (goal: number) => void;
  onCompleteAttempt: (updatedItem: ArchiveItem, attempt: ReviewAttempt) => Promise<void>;
  onClearCustomQueue: () => void;
  onGoToArchive: () => void;
}

const RATING_BUTTONS: { rating: ReviewRating; label: string; sub: string; cls: string }[] = [
  {
    rating: 'again',
    label: 'Again',
    sub: 'Không nhớ',
    cls: 'border-[#E8755B]/55 bg-[#FFCCCC]/45 text-[#832C22] hover:bg-[#FFCCCC]/80 dark:border-[#E8755B]/50 dark:bg-[#E8755B]/22 dark:text-[#FFD2CC] dark:hover:bg-[#E8755B]/35',
  },
  {
    rating: 'hard',
    label: 'Hard',
    sub: 'Khó nhớ',
    cls: 'border-[#EAAF3E]/55 bg-[#FFDB7B]/40 text-[#734A08] hover:bg-[#FFDB7B]/75 dark:border-[#FFDB7B]/45 dark:bg-[#EAAF3E]/20 dark:text-[#FFE099] dark:hover:bg-[#EAAF3E]/35',
  },
  {
    rating: 'good',
    label: 'Good',
    sub: 'Nhớ được',
    cls: 'border-[#9FAF64]/60 bg-[#B2D0B5]/45 text-[#315236] hover:bg-[#B2D0B5]/80 dark:border-[#B2D0B5]/45 dark:bg-[#9FAF64]/22 dark:text-[#D4E69E] dark:hover:bg-[#9FAF64]/35',
  },
  {
    rating: 'easy',
    label: 'Easy',
    sub: 'Nhớ rất tốt',
    cls: 'border-[#6C909E]/55 bg-[#C8E4E8]/55 text-[#2D4F5C] hover:bg-[#C8E4E8]/90 dark:border-[#ADCCD1]/45 dark:bg-[#6C909E]/25 dark:text-[#C8E4E8] dark:hover:bg-[#6C909E]/40',
  },
];

export function ReviewView({
  archive,
  customQueue,
  streak,
  onChangeDailyGoal,
  onCompleteAttempt,
  onClearCustomQueue,
  onGoToArchive,
}: ReviewViewProps) {
  const [persistedHistory, setPersistedHistory] = useState<ReviewAttempt[]>([]);
  const [showHistoryPanel, setShowHistoryPanel] = useState(false);

  useEffect(() => {
    let active = true;
    getReviewHistory(60).then((rows) => {
      if (active) setPersistedHistory(rows);
    });
    return () => {
      active = false;
    };
  }, []);

  const sessionItems = useMemo(() => {
    if (customQueue && customQueue.length > 0) return customQueue;
    const due = archive.filter((item) => isDueForReview(item));
    return due.length > 0 ? due : archive.slice(0, 8);
  }, [archive, customQueue]);

  const [exercises, setExercises] = useState(() => buildReviewSession(sessionItems, archive));
  const [currentIndex, setCurrentIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [textInput, setTextInput] = useState('');
  const [wordOrderPick, setWordOrderPick] = useState<string[]>([]);
  const [attempts, setAttempts] = useState<ReviewAttempt[]>([]);
  const [aiExplanations, setAiExplanations] = useState<Record<string, string>>({});
  const [explainingId, setExplainingId] = useState<string | null>(null);
  const [explainError, setExplainError] = useState<string | null>(null);
  const [retryIndices, setRetryIndices] = useState<Set<number>>(() => new Set());
  const requeuedItemIdsRef = useRef<Set<string>>(new Set());
  const cardStartRef = useRef<number>(Date.now());

  const queueKey = customQueue ? customQueue.map((i) => i.id).join(',') : 'default';
  useEffect(() => {
    setExercises(buildReviewSession(sessionItems, archive));
    setRetryIndices(new Set());
    requeuedItemIdsRef.current = new Set();
    setCurrentIndex(0);
    setRevealed(false);
    setShowHint(false);
    setSelectedOption(null);
    setTextInput('');
    setWordOrderPick([]);
    setAttempts([]);
    setAiExplanations({});
    setExplainError(null);
    cardStartRef.current = Date.now();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queueKey]);

  useEffect(() => {
    if (exercises.length === 0 && sessionItems.length > 0) {
      setExercises(buildReviewSession(sessionItems, archive));
      cardStartRef.current = Date.now();
    }
  }, [archive, exercises.length, sessionItems]);

  // Ref-based bridge so the keyboard shortcut hook stays unconditionally above early returns
  const keyActionRef = useRef<{
    active: boolean;
    revealed: boolean;
    onReveal: () => void;
    onRate: (rating: ReviewRating) => void;
  }>({
    active: false,
    revealed: false,
    onReveal: () => undefined,
    onRate: () => undefined,
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const state = keyActionRef.current;
      if (!state.active) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if (e.code === 'Space' && !state.revealed) {
        e.preventDefault();
        state.onReveal();
      } else if (state.revealed) {
        if (e.key === '1') {
          e.preventDefault();
          state.onRate('again');
        } else if (e.key === '2') {
          e.preventDefault();
          state.onRate('hard');
        } else if (e.key === '3') {
          e.preventDefault();
          state.onRate('good');
        } else if (e.key === '4') {
          e.preventDefault();
          state.onRate('easy');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const formatAttemptTime = (ts: number) => {
    try {
      return new Date(ts).toLocaleString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  const persistedHistorySection = persistedHistory.length > 0 ? (
    <div className="mx-auto mt-5 max-w-2xl rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] shadow-[0_6px_24px_-12px_rgba(170,105,91,0.14)] dark:border-[#523E33] dark:bg-[#2E231D]">
      <button
        type="button"
        onClick={() => setShowHistoryPanel((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-5 py-3.5 text-left text-xs font-extrabold text-[#4E3629] dark:text-[#FDF3E7]"
      >
        <span className="inline-flex items-center gap-2">
          <History className="h-4 w-4 text-[#AA695B] dark:text-[#FFB76D]" />
          Lịch sử ôn tập gần đây ({persistedHistory.length} lượt)
        </span>
        {showHistoryPanel ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
      </button>
      {showHistoryPanel && (
        <div className="max-h-72 space-y-2 overflow-y-auto border-t border-dashed border-[#EBD8C3] px-5 py-3.5 dark:border-[#523E33]">
          {persistedHistory.slice(0, 30).map((att, idx) => (
            <div
              key={`${att.itemId}-${att.timestamp}-${idx}`}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#FFFBF5] px-3.5 py-2 text-xs dark:bg-[#3A2C24]"
            >
              <div className="min-w-0 flex-1">
                <span className="font-korean font-bold text-[#4E3629] dark:text-[#FDF3E7]">
                  {att.korean}
                </span>
                <span className="mx-1.5 text-[#D8B69B]">·</span>
                <span
                  className={`font-bold capitalize ${
                    att.rating === 'again'
                      ? 'text-[#A83B28] dark:text-[#FFD2CC]'
                      : att.rating === 'hard'
                        ? 'text-[#8C5B0A] dark:text-[#FFE099]'
                        : 'text-[#315236] dark:text-[#D4E69E]'
                  }`}
                >
                  {att.rating}
                </span>
              </div>
              <div className="flex items-center gap-2.5 text-[11px] text-[#735343] dark:text-[#D8BFA9]">
                <span className="font-mono font-bold tabular-nums">
                  +{formatIntervalLabelVi(att.nextIntervalDays)}
                </span>
                <span className="font-mono opacity-80">{formatAttemptTime(att.timestamp)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  ) : null;

  if (archive.length === 0) {
    keyActionRef.current.active = false;
    return (
      <div>
        <div className="mx-auto max-w-lg rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-10 text-center shadow-[0_8px_28px_-12px_rgba(170,105,91,0.14)] dark:border-[#523E33] dark:bg-[#2E231D]">
          <DoodleBlobCluster className="mx-auto h-12 w-16" />
          <h2 className="mt-3 text-lg font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
            Chưa có kiến thức để ôn Flashcard
          </h2>
          <p className="mt-2 text-sm text-[#735343] dark:text-[#D8BFA9]">
            Hãy phân tích và lưu một số từ vựng, ngữ pháp hoặc câu trước để bắt đầu phiên ôn tập lặp lại ngắt quãng nhé.
          </p>
          <button
            type="button"
            onClick={onGoToArchive}
            className="mt-5 rounded-full bg-[#DD5A28] px-6 py-2.5 text-sm font-extrabold text-white hover:bg-[#C74B1C] dark:bg-[#FFB76D] dark:text-[#2E1E14]"
          >
            Về Kho lưu trữ
          </button>
        </div>
        {persistedHistorySection}
      </div>
    );
  }

  const isFinished = currentIndex >= exercises.length;

  const handleRestartSession = () => {
    onClearCustomQueue();
    const freshDue = archive.filter((item) => isDueForReview(item));
    const pool = freshDue.length > 0 ? freshDue : archive.slice(0, 8);
    setExercises(buildReviewSession(pool, archive));
    setRetryIndices(new Set());
    requeuedItemIdsRef.current = new Set();
    setCurrentIndex(0);
    setRevealed(false);
    setShowHint(false);
    setSelectedOption(null);
    setTextInput('');
    setWordOrderPick([]);
    setAttempts([]);
    setAiExplanations({});
    setExplainError(null);
    cardStartRef.current = Date.now();
  };

  const handleExplainMistake = async (att: ReviewAttempt) => {
    setExplainingId(att.itemId);
    setExplainError(null);
    try {
      const resp = await fetch('/api/explain-mistake', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          korean: att.korean,
          expected: att.correctAnswer,
          userAnswer: att.userAnswer || att.rating,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Không thể lấy giải thích từ AI.');
      }
      setAiExplanations((prev) => ({ ...prev, [att.itemId]: data.explanation }));
    } catch (err) {
      setExplainError(err instanceof Error ? err.message : 'Lỗi kết nối AI.');
    } finally {
      setExplainingId(null);
    }
  };

  if (isFinished) {
    keyActionRef.current.active = false;
    const goodCount = attempts.filter((a) => a.rating !== 'again').length;
    const missed = attempts.filter((a) => a.rating === 'again');
    const accuracy = attempts.length > 0 ? Math.round((goodCount / attempts.length) * 100) : 0;

    return (
      <div>
        <div className="mx-auto max-w-2xl space-y-5">
          <div className="rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-6 shadow-[0_8px_28px_-12px_rgba(170,105,91,0.16)] sm:p-8 dark:border-[#523E33] dark:bg-[#2E231D]">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
                Hoàn thành phiên ôn tập rồi!
              </h1>
              <p className="mt-1 text-sm text-[#735343] dark:text-[#D8BFA9]">
                Lịch ôn tập lặp lại ngắt quãng đã được cập nhật cho từng mục.
              </p>
            </div>
            <DoodleFlower className="h-10 w-10 shrink-0" color="#FEA365" />
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 border-y border-dashed border-[#EBD8C3] py-5 sm:grid-cols-4 dark:border-[#523E33]">
            <div className="rounded-2xl bg-[#F9E5CC]/50 p-3 text-center dark:bg-[#3A2C24]">
              <div className="font-mono text-2xl font-bold tabular-nums text-[#4E3629] dark:text-[#FDF3E7]">
                {attempts.length}
              </div>
              <div className="text-xs font-bold text-[#735343] dark:text-[#D8BFA9]">Đã ôn tập</div>
            </div>
            <div className="rounded-2xl bg-[#B2D0B5]/45 p-3 text-center dark:bg-[#9FAF64]/25">
              <div className="font-mono text-2xl font-bold tabular-nums text-[#315236] dark:text-[#D4E69E]">
                {goodCount}
              </div>
              <div className="text-xs font-bold text-[#315236]/80 dark:text-[#D4E69E]">Nhớ tốt</div>
            </div>
            <div className="rounded-2xl bg-[#FFCCCC]/50 p-3 text-center dark:bg-[#E8755B]/25">
              <div className="font-mono text-2xl font-bold tabular-nums text-[#832C22] dark:text-[#FFD2CC]">
                {missed.length}
              </div>
              <div className="text-xs font-bold text-[#832C22]/80 dark:text-[#FFD2CC]">Cần ôn lại</div>
            </div>
            <div className="rounded-2xl bg-[#C8E4E8]/55 p-3 text-center dark:bg-[#6C909E]/25">
              <div className="font-mono text-2xl font-bold tabular-nums text-[#2D4F5C] dark:text-[#C8E4E8]">
                {accuracy}%
              </div>
              <div className="text-xs font-bold text-[#2D4F5C]/80 dark:text-[#C8E4E8]">Tỷ lệ nhớ</div>
            </div>
          </div>

          {explainError && (
            <div className="mt-4 rounded-2xl border border-[#E8755B]/40 bg-[#FFCCCC]/45 px-4 py-2.5 text-xs font-semibold text-[#832C22] dark:text-[#FFD2CC]">
              {explainError}
            </div>
          )}

          <div className="mt-5 space-y-2.5">
            <h3 className="text-xs font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
              Lịch ôn tập tiếp theo
            </h3>
            {attempts.map((att, idx) => (
              <div
                key={`${att.itemId}-${idx}`}
                className="rounded-2xl border border-[#EBD8C3] bg-[#FFFBF5] p-3.5 text-xs dark:border-[#523E33] dark:bg-[#3A2C24]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-korean text-sm font-bold text-[#4E3629] dark:text-[#FDF3E7]">
                      {att.korean}
                    </span>
                    <span className="mx-2 text-[#D8B69B]">·</span>
                    <span className="text-[#735343] dark:text-[#D8BFA9]">
                      Đánh giá: <strong className="capitalize">{att.rating}</strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-bold tabular-nums text-[#5C412E] dark:text-[#E8D4C2]">
                      Ôn lại sau {formatIntervalLabelVi(att.nextIntervalDays)}
                    </span>
                    {att.rating === 'again' && !aiExplanations[att.itemId] && (
                      <button
                        type="button"
                        disabled={explainingId === att.itemId}
                        onClick={() => handleExplainMistake(att)}
                        className="inline-flex items-center gap-1 rounded-full bg-[#FEE8DD] px-3 py-1 font-bold text-[#B84A24] hover:bg-[#FBC9AE]/75 dark:bg-[#2E231D] dark:text-[#FFB76D]"
                      >
                        {explainingId === att.itemId && (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        )}
                        Giải thích bằng AI
                      </button>
                    )}
                  </div>
                </div>
                {aiExplanations[att.itemId] && (
                  <p className="mt-2 rounded-xl bg-[#F9E5CC]/45 p-3 leading-relaxed text-[#5C412E] dark:bg-[#2E231D] dark:text-[#E8D4C2]">
                    {aiExplanations[att.itemId]}
                  </p>
                )}
              </div>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={onGoToArchive}
              className="rounded-full border border-[#EBD8C3] bg-[#FFFFFF] px-4 py-2 text-xs font-bold text-[#5C412E] hover:bg-[#F9E5CC]/60 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#E8D4C2]"
            >
              Về Kho lưu trữ
            </button>
            <button
              type="button"
              onClick={handleRestartSession}
              className="inline-flex items-center gap-2 rounded-full bg-[#DD5A28] px-5 py-2.5 text-xs font-extrabold text-white hover:bg-[#C74B1C] dark:bg-[#FFB76D] dark:text-[#2E1E14]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Ôn phiên tiếp theo
            </button>
            </div>
          </div>
        </div>
        {persistedHistorySection}
      </div>
    );
  }

  const exercise = exercises[currentIndex];
  const activeItem = archive.find((i) => i.id === exercise.itemId) || sessionItems[0];
  const intervalPreview = previewNextIntervals(activeItem.srs);

  const isMultipleChoice = exercise.kind === 'multiple_choice' || exercise.kind === 'grammar_choice';
  const isWordOrder = exercise.kind === 'word_order' && exercise.wordBank;
  const isTextInput = exercise.kind === 'fill_blank' || exercise.kind === 'conjugation';

  const assembledSentence = wordOrderPick.join(' ');
  const isOptionCorrect =
    selectedOption !== null && selectedOption.trim() === exercise.correctAnswer.trim();
  const isWordOrderCorrect =
    isWordOrder &&
    wordOrderPick.length === exercise.wordBank!.length &&
    assembledSentence.replace(/\s+/g, '') === exercise.correctAnswer.replace(/\s+/g, '');

  const normalizeAnswerText = (val: string) =>
    val
      .trim()
      .toLowerCase()
      .replace(/[\s.,!?;:'"()[\]~·。？！]/g, '');
  const hasTypedAnswer = isTextInput && textInput.trim().length > 0;
  const isTextInputCorrect =
    hasTypedAnswer &&
    normalizeAnswerText(textInput) === normalizeAnswerText(exercise.correctAnswer);

  const isCurrentRetry = retryIndices.has(currentIndex);

  const handleRate = async (rating: ReviewRating) => {
    const elapsedMs = Date.now() - cardStartRef.current;
    const nextSrs = calculateNextSRS(activeItem.srs, {
      rating,
      responseTimeMs: elapsedMs,
      usedHint: showHint,
    });
    const updatedItem: ArchiveItem = {
      ...activeItem,
      srs: nextSrs,
      updatedAt: Date.now(),
    };
    const attempt: ReviewAttempt = {
      itemId: activeItem.id,
      itemTitle: activeItem.title,
      korean: activeItem.korean,
      rating,
      usedHint: showHint,
      responseTimeMs: elapsedMs,
      isCorrect: rating !== 'again',
      kind: exercise.kind,
      userAnswer: selectedOption || textInput || assembledSentence || undefined,
      correctAnswer: exercise.expectedDisplay,
      nextIntervalDays: nextSrs.intervalDays,
      timestamp: Date.now(),
    };
    setAttempts((prev) => [...prev, attempt]);
    setPersistedHistory((prev) => [attempt, ...prev].slice(0, 60));
    await onCompleteAttempt(updatedItem, attempt);

    // Re-queue forgotten ("Again") cards once within the same session for active recall
    if (rating === 'again' && !requeuedItemIdsRef.current.has(activeItem.id)) {
      requeuedItemIdsRef.current.add(activeItem.id);
      const insertAt = Math.min(exercises.length, currentIndex + 3);
      setExercises((prev) => {
        const next = [...prev];
        const safeIdx = Math.min(next.length, insertAt);
        next.splice(safeIdx, 0, { ...exercise });
        return next;
      });
      setRetryIndices((prev) => {
        const next = new Set<number>();
        prev.forEach((idx) => next.add(idx >= insertAt ? idx + 1 : idx));
        next.add(insertAt);
        return next;
      });
    }

    setCurrentIndex((i) => i + 1);
    setRevealed(false);
    setShowHint(false);
    setSelectedOption(null);
    setTextInput('');
    setWordOrderPick([]);
    cardStartRef.current = Date.now();
  };

  keyActionRef.current = {
    active: !isFinished,
    revealed,
    onReveal: () => setRevealed(true),
    onRate: (r) => void handleRate(r),
  };

  const goalPct = Math.min(100, Math.round((streak.todayCount / Math.max(1, streak.dailyGoal)) * 100));
  const goalMet = streak.todayCount >= streak.dailyGoal;

  return (
    <div>
      <div className="mx-auto max-w-2xl space-y-4">
        {/* Cute Daily Goal & Streak Strip */}
      <div className="rounded-3xl border border-[#FBC9AE]/80 bg-gradient-to-r from-[#FEE8DD]/80 to-[#FFDB7B]/30 px-5 py-3.5 shadow-[0_4px_18px_-10px_rgba(249,121,64,0.18)] dark:border-[#6B5142] dark:from-[#3A2C24] dark:to-[#2E231D]">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
              <Flame
                className={`h-4 w-4 ${
                  streak.streakCount > 0
                    ? 'text-[#F97940] dark:text-[#FFB76D]'
                    : 'text-[#B59782]'
                }`}
              />
              Chuỗi {streak.streakCount} ngày
            </span>
            {streak.longestStreak > streak.streakCount && (
              <span className="font-semibold text-[#8C6B59] dark:text-[#C9B09A]">
                Kỷ lục: {streak.longestStreak} ngày
              </span>
            )}
            <span
              className={`font-mono font-bold tabular-nums ${
                goalMet
                  ? 'text-[#315236] dark:text-[#D4E69E]'
                  : 'text-[#735343] dark:text-[#D8BFA9]'
              }`}
            >
              Hôm nay: {streak.todayCount}/{streak.dailyGoal} thẻ{goalMet ? ' · Đạt mục tiêu' : ''}
            </span>
          </div>

          <label className="inline-flex items-center gap-1.5 font-bold text-[#735343] dark:text-[#D8BFA9]">
            <span>Mục tiêu:</span>
            <select
              aria-label="Mục tiêu ôn tập mỗi ngày"
              value={streak.dailyGoal}
              onChange={(e) => onChangeDailyGoal(Number(e.target.value))}
              className="rounded-full border border-[#EBD8C3] bg-[#FFFDF9] px-3 py-1 text-xs font-bold text-[#4E3629] focus:border-[#F97940] focus:outline-none dark:border-[#523E33] dark:bg-[#2E231D] dark:text-[#FDF3E7]"
            >
              {DAILY_GOAL_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt} thẻ/ngày
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#FFFFFF]/80 dark:bg-[#231A15]/70">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              goalMet ? 'bg-[#9FAF64] dark:bg-[#B9D672]' : 'bg-[#F97940] dark:bg-[#FFB76D]'
            }`}
            style={{ width: `${goalPct}%` }}
          />
        </div>
      </div>

      {/* Progress */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs font-bold text-[#735343] dark:text-[#D8BFA9]">
        <div className="flex flex-wrap items-center gap-2">
          <span>{exercise.promptLabelVi}</span>
          {isCurrentRetry && (
            <span className="rounded-full bg-[#FFCCCC]/75 px-2.5 py-0.5 text-[11px] font-extrabold text-[#832C22] dark:bg-[#E8755B]/30 dark:text-[#FFD2CC]">
              Ôn lại trong phiên
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          {customQueue && customQueue.length > 0 && (
            <button
              type="button"
              onClick={handleRestartSession}
              className="text-[#B84A24] hover:underline dark:text-[#FFB76D]"
            >
              Ôn toàn bộ thẻ đến hạn
            </button>
          )}
          <span className="font-mono tabular-nums">
            Thẻ {currentIndex + 1} / {exercises.length}
          </span>
        </div>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-[#EBD8C3]/70 dark:bg-[#3A2C24]">
        <div
          className="h-full rounded-full bg-[#DD5A28] transition-all duration-200 dark:bg-[#FFB76D]"
          style={{ width: `${((currentIndex + 1) / exercises.length) * 100}%` }}
        />
      </div>

      {/* Main Flashcard */}
      <div className="relative overflow-hidden rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-6 shadow-[0_10px_32px_-12px_rgba(170,105,91,0.18)] sm:p-8 dark:border-[#523E33] dark:bg-[#2E231D]">
        <DoodleSparkle className="pointer-events-none absolute top-4 right-4 h-5 w-5 opacity-70" color="#ADCCD1" />
        <DoodleSageCloud className="pointer-events-none absolute -bottom-3 -left-3 h-10 w-12 opacity-20" />

        <div className="relative text-center">
          <div className="font-korean text-2xl font-bold leading-snug text-[#4E3629] sm:text-3xl dark:text-[#FDF3E7]">
            {exercise.questionMain}
          </div>
          {exercise.questionSub && (
            <p className="mt-2 font-mono text-xs text-[#8C6B59] dark:text-[#C9B09A]">
              {exercise.questionSub}
            </p>
          )}

          {exercise.audioText && (
            <div className="mt-4 flex items-center justify-center">
              <button
                type="button"
                onClick={() => speakKorean(exercise.audioText!, 'normal')}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD8C3] bg-[#F9E5CC]/55 px-4 py-1.5 text-xs font-bold text-[#5C412E] hover:bg-[#F9E5CC]/90 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#E8D4C2]"
              >
                <Volume2 className="h-3.5 w-3.5 text-[#AA695B] dark:text-[#FFB76D]" />
                Nghe phát âm
              </button>
            </div>
          )}
        </div>

        {/* Interactive Body based on Exercise Kind */}
        {isMultipleChoice && exercise.options && (
          <div className="relative mt-6 grid gap-2.5 sm:grid-cols-2">
            {exercise.options.map((opt, idx) => {
              const chosen = selectedOption === opt;
              const isCorrect = opt === exercise.correctAnswer;
              let cls =
                'border-[#EBD8C3] bg-[#FFFBF5] text-[#4E3629] hover:border-[#F97940]/60 hover:bg-[#FEE8DD]/55 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#FDF3E7] dark:hover:bg-[#523E33]';
              if (revealed || selectedOption) {
                if (isCorrect) {
                  cls =
                    'border-[#9FAF64] bg-[#B2D0B5]/50 text-[#315236] dark:border-[#B9D672] dark:bg-[#9FAF64]/28 dark:text-[#D4E69E]';
                } else if (chosen) {
                  cls =
                    'border-[#E8755B] bg-[#FFCCCC]/55 text-[#832C22] dark:border-[#E8755B] dark:bg-[#E8755B]/25 dark:text-[#FFD2CC]';
                }
              }
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setSelectedOption(opt);
                    setRevealed(true);
                  }}
                  className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-left text-sm font-bold transition-colors ${cls}`}
                >
                  <span>{opt}</span>
                  {(revealed || selectedOption) && isCorrect && (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  )}
                  {(revealed || selectedOption) && chosen && !isCorrect && (
                    <XCircle className="h-4 w-4 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        )}

        {isWordOrder && (
          <div className="relative mt-6 space-y-4">
            <div className="min-h-[56px] rounded-2xl border-2 border-dashed border-[#EABD86] bg-[#F9E5CC]/35 p-3 text-center dark:border-[#6B5142] dark:bg-[#3A2C24]">
              {wordOrderPick.length === 0 ? (
                <span className="text-xs font-semibold text-[#8C6B59] dark:text-[#C9B09A]">
                  Chọn các từ bên dưới theo đúng thứ tự...
                </span>
              ) : (
                <div className="flex flex-wrap justify-center gap-2">
                  {wordOrderPick.map((word, idx) => (
                    <button
                      key={`${word}-${idx}`}
                      type="button"
                      onClick={() =>
                        setWordOrderPick((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="font-korean rounded-full border border-[#F97940]/45 bg-[#FEE8DD] px-3.5 py-1 text-sm font-bold text-[#B84A24] dark:border-[#FFB76D]/45 dark:bg-[#523E33] dark:text-[#FFB76D]"
                    >
                      {word}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap justify-center gap-2">
              {exercise.wordBank!.map((word, idx) => {
                const usedCount = wordOrderPick.filter((w) => w === word).length;
                const totalCount = exercise.wordBank!.filter((w) => w === word).length;
                const exhausted = usedCount >= totalCount;
                return (
                  <button
                    key={`${word}-${idx}`}
                    type="button"
                    disabled={exhausted}
                    onClick={() => setWordOrderPick((prev) => [...prev, word])}
                    className="font-korean rounded-full border border-[#EBD8C3] bg-[#FFFBF5] px-4 py-1.5 text-sm font-bold text-[#4E3629] hover:bg-[#FEE8DD]/70 disabled:opacity-30 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#FDF3E7] dark:hover:bg-[#523E33]"
                  >
                    {word}
                  </button>
                );
              })}
            </div>

            {revealed && (
              <p
                className={`text-center text-xs font-extrabold ${
                  isWordOrderCorrect
                    ? 'text-[#315236] dark:text-[#D4E69E]'
                    : 'text-[#832C22] dark:text-[#FFD2CC]'
                }`}
              >
                {isWordOrderCorrect
                  ? 'Chính xác!'
                  : `Thứ tự đúng: ${exercise.correctAnswer}`}
              </p>
            )}
          </div>
        )}

        {isTextInput && (
          <div className="relative mt-6">
            <label htmlFor="review-answer-input" className="sr-only">
              Nhập câu trả lời của bạn
            </label>
            <input
              id="review-answer-input"
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') setRevealed(true);
              }}
              placeholder="Gõ đáp án tiếng Hàn hoặc tự kiểm tra..."
              className="font-korean w-full rounded-full border border-[#EBD8C3] bg-[#FFFBF5] px-5 py-3 text-center text-base font-semibold text-[#4E3629] placeholder:text-[#9A7A68] focus:border-[#F97940] focus:outline-none dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#FDF3E7]"
            />
          </div>
        )}

        {/* Hint & Reveal actions */}
        <div className="relative mt-6 flex flex-wrap items-center justify-center gap-3">
          {exercise.hint && !showHint && (
            <button
              type="button"
              onClick={() => setShowHint(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD8C3] bg-[#F9E5CC]/55 px-4 py-2 text-xs font-bold text-[#5C412E] hover:bg-[#F9E5CC]/90 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#E8D4C2]"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              Xem gợi ý
            </button>
          )}
          {!revealed && (
            <button
              type="button"
              onClick={() => setRevealed(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#DD5A28] px-6 py-2.5 text-xs font-extrabold text-white shadow-[0_6px_16px_-6px_rgba(221,90,40,0.45)] hover:bg-[#C74B1C] dark:bg-[#FFB76D] dark:text-[#2E1E14]"
            >
              <Eye className="h-3.5 w-3.5" />
              {hasTypedAnswer ? 'Kiểm tra & Xem đáp án' : 'Xem đáp án'}
            </button>
          )}
        </div>

        {showHint && exercise.hint && (
          <div className="relative mt-4 rounded-2xl bg-[#FFDB7B]/35 px-4 py-2.5 text-center text-xs font-semibold text-[#734A08] dark:bg-[#EAAF3E]/20 dark:text-[#FFE099]">
            Gợi ý: {exercise.hint}
          </div>
        )}

        {/* Revealed Answer Panel */}
        {revealed && (
          <div className="relative mt-6 border-t border-dashed border-[#EBD8C3] pt-5 dark:border-[#523E33]">
            <div className="text-center">
              <div className="text-xs font-bold text-[#735343] dark:text-[#D8BFA9]">
                Đáp án chuẩn
                {isMultipleChoice && (isOptionCorrect ? ' · Bạn chọn đúng' : ' · Bạn chọn chưa đúng')}
                {hasTypedAnswer &&
                  (isTextInputCorrect
                    ? ' · Bạn gõ chính xác!'
                    : ' · Chưa khớp, so sánh lại nhé')}
              </div>
              {hasTypedAnswer && (
                <div
                  className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-bold ${
                    isTextInputCorrect
                      ? 'bg-[#B2D0B5]/55 text-[#315236] dark:bg-[#9FAF64]/28 dark:text-[#D4E69E]'
                      : 'bg-[#FFCCCC]/60 text-[#832C22] dark:bg-[#E8755B]/25 dark:text-[#FFD2CC]'
                  }`}
                >
                  {isTextInputCorrect ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5" />
                  )}
                  <span className="font-korean">Bạn gõ: {textInput.trim()}</span>
                </div>
              )}
              <div className="font-korean mt-1 text-lg font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
                {exercise.expectedDisplay}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#6B4F3E] dark:text-[#E8D4C2]">
                {exercise.explanationVi}
              </p>
              {exercise.contextSentence && (
                <p className="font-korean mt-2 text-xs font-medium text-[#735343] dark:text-[#D8BFA9]">
                  {exercise.contextSentence}
                </p>
              )}
            </div>

            {/* 4-Rating Spaced Repetition Pill Bar */}
            <div className="mt-6">
              <div className="mb-2.5 text-center text-xs font-bold text-[#735343] dark:text-[#D8BFA9]">
                Đánh giá mức độ ghi nhớ để tính lịch ôn tập tiếp theo:
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {RATING_BUTTONS.map((btn, idx) => (
                  <button
                    key={btn.rating}
                    type="button"
                    onClick={() => handleRate(btn.rating)}
                    className={`flex flex-col items-center rounded-full border px-3 py-2.5 transition-all active:scale-95 ${btn.cls}`}
                  >
                    <span className="text-sm font-extrabold">
                      {btn.label}
                      <span className="ml-1 hidden font-mono text-[10px] opacity-60 sm:inline">
                        [{idx + 1}]
                      </span>
                    </span>
                    <span className="text-[11px] font-semibold opacity-90">{btn.sub}</span>
                    <span className="mt-0.5 font-mono text-[10px] font-bold tabular-nums opacity-85">
                      {intervalPreview[btn.rating]}
                    </span>
                  </button>
                ))}
              </div>
              <p className="mt-3 hidden text-center text-[11px] font-medium text-[#8C6B59] sm:block dark:text-[#C9B09A]">
                Mẹo: nhấn <kbd className="rounded bg-[#F9E5CC]/80 px-1.5 py-0.5 font-mono text-[10px] dark:bg-[#3A2C24]">Space</kbd> mở đáp án · phím <kbd className="rounded bg-[#F9E5CC]/80 px-1.5 py-0.5 font-mono text-[10px] dark:bg-[#3A2C24]">1–4</kbd> đánh giá · thẻ &ldquo;Again&rdquo; sẽ tự lặp lại trong phiên.
              </p>
            </div>
          </div>
        )}
      </div>
      {persistedHistorySection}
    </div>
    </div>
  );
}
