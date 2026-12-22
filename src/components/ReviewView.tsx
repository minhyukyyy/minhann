import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Eye, Flame, HelpCircle, Loader2, RotateCcw, Volume2, XCircle } from 'lucide-react';
import { ArchiveItem, ReviewAttempt, ReviewRating } from '../types/hangul';
import { buildReviewSession } from '../utils/exercises';
import { calculateNextSRS, formatIntervalLabelVi, isDueForReview, previewNextIntervals } from '../utils/srs';
import { DAILY_GOAL_OPTIONS, StreakState } from '../utils/streak';
import { speakKorean } from '../utils/tts';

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
    cls: 'border-[#DC2626]/35 text-[#B91C1C] hover:bg-[#DC2626]/10 dark:border-[#F87171]/40 dark:text-[#FCA5A5] dark:hover:bg-[#DC2626]/20',
  },
  {
    rating: 'hard',
    label: 'Hard',
    sub: 'Khó nhớ',
    cls: 'border-[#D97706]/35 text-[#B45309] hover:bg-[#D97706]/10 dark:border-[#FBBF24]/40 dark:text-[#FCD34D] dark:hover:bg-[#D97706]/20',
  },
  {
    rating: 'good',
    label: 'Good',
    sub: 'Nhớ được',
    cls: 'border-[#16A34A]/35 text-[#15803D] hover:bg-[#16A34A]/10 dark:border-[#4ADE80]/40 dark:text-[#86EFAC] dark:hover:bg-[#16A34A]/20',
  },
  {
    rating: 'easy',
    label: 'Easy',
    sub: 'Nhớ rất tốt',
    cls: 'border-[#2563EB]/35 text-[#1D4ED8] hover:bg-[#2563EB]/10 dark:border-[#60A5FA]/40 dark:text-[#93C5FD] dark:hover:bg-[#2563EB]/20',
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
  const cardStartRef = useRef<number>(Date.now());

  // Reset only when session source changes from customQueue toggle
  const queueKey = customQueue ? customQueue.map((i) => i.id).join(',') : 'default';
  useEffect(() => {
    setExercises(buildReviewSession(sessionItems, archive));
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

  // Populate session if user lands on Review before async IndexedDB hydration finishes
  useEffect(() => {
    if (exercises.length === 0 && sessionItems.length > 0) {
      setExercises(buildReviewSession(sessionItems, archive));
      cardStartRef.current = Date.now();
    }
  }, [archive, exercises.length, sessionItems]);

  if (archive.length === 0) {
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-[#E2E6EC] bg-[#FFFFFF] p-10 text-center dark:border-[#243044] dark:bg-[#131A26]">
        <h2 className="text-lg font-bold text-[#111827] dark:text-[#F3F4F6]">
          Chưa có kiến thức để ôn tập
        </h2>
        <p className="mt-2 text-sm text-[#525B6B] dark:text-[#94A3B8]">
          Hãy phân tích và lưu một số từ vựng, ngữ pháp hoặc câu trước khi bắt đầu phiên ôn tập Spaced Repetition.
        </p>
        <button
          type="button"
          onClick={onGoToArchive}
          className="mt-5 rounded-lg bg-[#1E3A8A] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#1D4ED8]"
        >
          Về Kho lưu trữ
        </button>
      </div>
    );
  }

  const isFinished = currentIndex >= exercises.length;

  const handleRestartSession = () => {
    onClearCustomQueue();
    const freshDue = archive.filter((item) => isDueForReview(item));
    const pool = freshDue.length > 0 ? freshDue : archive.slice(0, 8);
    setExercises(buildReviewSession(pool, archive));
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
    const goodCount = attempts.filter((a) => a.rating !== 'again').length;
    const missed = attempts.filter((a) => a.rating === 'again');
    const accuracy = attempts.length > 0 ? Math.round((goodCount / attempts.length) * 100) : 0;

    return (
      <div className="mx-auto max-w-2xl space-y-5">
        <div className="rounded-xl border border-[#E2E6EC] bg-[#FFFFFF] p-6 sm:p-8 dark:border-[#243044] dark:bg-[#131A26]">
          <h1 className="text-2xl font-bold text-[#111827] dark:text-[#F3F4F6]">
            Hoàn thành phiên ôn tập
          </h1>
          <p className="mt-1 text-sm text-[#525B6B] dark:text-[#94A3B8]">
            Lịch ôn tập lặp lại ngắt quãng (Spaced Repetition) đã được cập nhật cho từng mục.
          </p>

          <div className="mt-6 grid grid-cols-2 gap-4 border-y border-[#E2E6EC] py-5 sm:grid-cols-4 dark:border-[#243044]">
            <div>
              <div className="font-mono text-2xl font-bold tabular-nums text-[#111827] dark:text-[#F3F4F6]">
                {attempts.length}
              </div>
              <div className="text-xs text-[#525B6B] dark:text-[#94A3B8]">Đã ôn tập</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-bold tabular-nums text-[#15803D] dark:text-[#86EFAC]">
                {goodCount}
              </div>
              <div className="text-xs text-[#525B6B] dark:text-[#94A3B8]">Nhớ tốt</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-bold tabular-nums text-[#B91C1C] dark:text-[#FCA5A5]">
                {missed.length}
              </div>
              <div className="text-xs text-[#525B6B] dark:text-[#94A3B8]">Cần ôn lại</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-bold tabular-nums text-[#1E3A8A] dark:text-[#60A5FA]">
                {accuracy}%
              </div>
              <div className="text-xs text-[#525B6B] dark:text-[#94A3B8]">Tỷ lệ nhớ</div>
            </div>
          </div>

          {explainError && (
            <div className="mt-4 rounded-lg border border-[#DC2626]/25 bg-[#DC2626]/5 px-3 py-2 text-xs text-[#B91C1C] dark:text-[#FCA5A5]">
              {explainError}
            </div>
          )}

          <div className="mt-5 space-y-2.5">
            <h3 className="text-xs font-semibold text-[#111827] dark:text-[#F3F4F6]">
              Lịch ôn tập tiếp theo
            </h3>
            {attempts.map((att, idx) => (
              <div
                key={`${att.itemId}-${idx}`}
                className="rounded-lg border border-[#E2E6EC] p-3 text-xs dark:border-[#243044]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-korean text-sm font-semibold text-[#111827] dark:text-[#F3F4F6]">
                      {att.korean}
                    </span>
                    <span className="mx-2 text-[#94A3B8]">·</span>
                    <span className="text-[#525B6B] dark:text-[#94A3B8]">
                      Đánh giá: <strong className="capitalize">{att.rating}</strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono tabular-nums text-[#374151] dark:text-[#CBD5E1]">
                      Ôn lại sau {formatIntervalLabelVi(att.nextIntervalDays)}
                    </span>
                    {att.rating === 'again' && !aiExplanations[att.itemId] && (
                      <button
                        type="button"
                        disabled={explainingId === att.itemId}
                        onClick={() => handleExplainMistake(att)}
                        className="inline-flex items-center gap-1 font-medium text-[#1E3A8A] hover:underline dark:text-[#60A5FA]"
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
                  <p className="mt-2 rounded bg-[#F8F9FB] p-2.5 leading-relaxed text-[#374151] dark:bg-[#0B0F17] dark:text-[#CBD5E1]">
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
              className="rounded-lg border border-[#E2E6EC] px-4 py-2 text-xs font-medium text-[#374151] hover:bg-[#F3F4F6] dark:border-[#243044] dark:text-[#CBD5E1]"
            >
              Về Kho lưu trữ
            </button>
            <button
              type="button"
              onClick={handleRestartSession}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1E3A8A] px-5 py-2 text-xs font-medium text-white hover:bg-[#1D4ED8] dark:bg-[#2563EB]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Ôn phiên tiếp theo
            </button>
          </div>
        </div>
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
    await onCompleteAttempt(updatedItem, attempt);

    setCurrentIndex((i) => i + 1);
    setRevealed(false);
    setShowHint(false);
    setSelectedOption(null);
    setTextInput('');
    setWordOrderPick([]);
    cardStartRef.current = Date.now();
  };

  const goalPct = Math.min(100, Math.round((streak.todayCount / Math.max(1, streak.dailyGoal)) * 100));
  const goalMet = streak.todayCount >= streak.dailyGoal;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {/* Daily Goal & Streak Strip */}
      <div className="rounded-xl border border-[#E2E6EC] bg-[#FFFFFF] px-4 py-3 dark:border-[#243044] dark:bg-[#131A26]">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#111827] dark:text-[#F3F4F6]">
              <Flame
                className={`h-4 w-4 ${
                  streak.streakCount > 0
                    ? 'text-[#D97706] dark:text-[#FBBF24]'
                    : 'text-[#94A3B8]'
                }`}
              />
              Chuỗi {streak.streakCount} ngày
            </span>
            {streak.longestStreak > streak.streakCount && (
              <span className="text-[#64748B] dark:text-[#94A3B8]">
                Kỷ lục: {streak.longestStreak} ngày
              </span>
            )}
            <span className={`font-mono tabular-nums ${goalMet ? 'font-medium text-[#15803D] dark:text-[#86EFAC]' : 'text-[#525B6B] dark:text-[#94A3B8]'}`}>
              Hôm nay: {streak.todayCount}/{streak.dailyGoal} thẻ{goalMet ? ' · Đạt mục tiêu' : ''}
            </span>
          </div>

          <label className="inline-flex items-center gap-1.5 text-[#525B6B] dark:text-[#94A3B8]">
            <span>Mục tiêu:</span>
            <select
              aria-label="Mục tiêu ôn tập mỗi ngày"
              value={streak.dailyGoal}
              onChange={(e) => onChangeDailyGoal(Number(e.target.value))}
              className="rounded-md border border-[#E2E6EC] bg-[#F8F9FB] px-2 py-1 text-xs font-medium text-[#111827] dark:border-[#243044] dark:bg-[#0B0F17] dark:text-[#F3F4F6]"
            >
              {DAILY_GOAL_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt} thẻ/ngày
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E9EDF2] dark:bg-[#1E293B]">
          <div
            className={`h-full transition-all duration-300 ${
              goalMet ? 'bg-[#16A34A] dark:bg-[#4ADE80]' : 'bg-[#1E3A8A] dark:bg-[#60A5FA]'
            }`}
            style={{ width: `${goalPct}%` }}
          />
        </div>
      </div>

      {/* Progress */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#525B6B] dark:text-[#94A3B8]">
        <span>
          {exercise.promptLabelVi}
        </span>
        <div className="flex items-center gap-3">
          {customQueue && customQueue.length > 0 && (
            <button
              type="button"
              onClick={handleRestartSession}
              className="font-medium text-[#1E3A8A] hover:underline dark:text-[#60A5FA]"
            >
              Ôn toàn bộ thẻ đến hạn
            </button>
          )}
          <span className="font-mono tabular-nums">
            Thẻ {currentIndex + 1} / {exercises.length}
          </span>
        </div>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E2E6EC] dark:bg-[#1E293B]">
        <div
          className="h-full bg-[#1E3A8A] transition-all duration-200 dark:bg-[#60A5FA]"
          style={{ width: `${((currentIndex + 1) / exercises.length) * 100}%` }}
        />
      </div>

      {/* Main Review Card */}
      <div className="rounded-xl border border-[#E2E6EC] bg-[#FFFFFF] p-6 sm:p-8 dark:border-[#243044] dark:bg-[#131A26]">
        <div className="text-center">
          <div className="font-korean text-2xl font-bold leading-snug text-[#111827] sm:text-3xl dark:text-[#F3F4F6]">
            {exercise.questionMain}
          </div>
          {exercise.questionSub && (
            <p className="mt-2 font-mono text-xs text-[#525B6B] dark:text-[#94A3B8]">
              {exercise.questionSub}
            </p>
          )}

          {exercise.audioText && (
            <div className="mt-4 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => speakKorean(exercise.audioText!, 'normal')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E6EC] px-3 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#F3F4F6] dark:border-[#243044] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B]"
              >
                <Volume2 className="h-3.5 w-3.5" />
                Nghe phát âm
              </button>
              <button
                type="button"
                onClick={() => speakKorean(exercise.audioText!, 'slow')}
                className="rounded-lg border border-[#E2E6EC] px-3 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#F3F4F6] dark:border-[#243044] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B]"
              >
                Chậm
              </button>
            </div>
          )}
        </div>

        {/* Interactive Body based on Exercise Kind */}
        {isMultipleChoice && exercise.options && (
          <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
            {exercise.options.map((opt, idx) => {
              const chosen = selectedOption === opt;
              const isCorrect = opt === exercise.correctAnswer;
              let cls =
                'border-[#E2E6EC] hover:border-[#1E3A8A]/50 hover:bg-[#F8F9FB] dark:border-[#243044] dark:hover:bg-[#1C2536]';
              if (revealed || selectedOption) {
                if (isCorrect) {
                  cls =
                    'border-[#16A34A] bg-[#16A34A]/10 text-[#15803D] dark:border-[#4ADE80] dark:text-[#86EFAC]';
                } else if (chosen) {
                  cls =
                    'border-[#DC2626] bg-[#DC2626]/10 text-[#B91C1C] dark:border-[#F87171] dark:text-[#FCA5A5]';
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
                  className={`flex items-center justify-between rounded-lg border px-4 py-3 text-left text-sm font-medium transition-colors ${cls}`}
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
          <div className="mt-6 space-y-4">
            <div className="min-h-[52px] rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8F9FB] p-3 text-center dark:border-[#334155] dark:bg-[#0B0F17]">
              {wordOrderPick.length === 0 ? (
                <span className="text-xs text-[#64748B]">Chọn các từ bên dưới theo đúng thứ tự...</span>
              ) : (
                <div className="flex flex-wrap justify-center gap-2">
                  {wordOrderPick.map((word, idx) => (
                    <button
                      key={`${word}-${idx}`}
                      type="button"
                      onClick={() =>
                        setWordOrderPick((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="font-korean rounded-md border border-[#1E3A8A]/35 bg-[#1E3A8A]/10 px-2.5 py-1 text-sm font-medium text-[#1E3A8A] dark:border-[#60A5FA]/40 dark:text-[#93C5FD]"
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
                    className="font-korean rounded-md border border-[#E2E6EC] px-3 py-1.5 text-sm font-medium text-[#111827] hover:bg-[#F3F4F6] disabled:opacity-30 dark:border-[#243044] dark:text-[#F3F4F6] dark:hover:bg-[#1E293B]"
                  >
                    {word}
                  </button>
                );
              })}
            </div>

            {revealed && (
              <p
                className={`text-center text-xs font-medium ${
                  isWordOrderCorrect
                    ? 'text-[#15803D] dark:text-[#86EFAC]'
                    : 'text-[#B91C1C] dark:text-[#FCA5A5]'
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
          <div className="mt-6">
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
              className="font-korean w-full rounded-lg border border-[#E2E6EC] bg-[#F8F9FB] px-4 py-2.5 text-center text-base text-[#111827] focus:border-[#1E3A8A] focus:outline-none dark:border-[#243044] dark:bg-[#0B0F17] dark:text-[#F3F4F6]"
            />
          </div>
        )}

        {/* Hint & Reveal actions */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {exercise.hint && !showHint && (
            <button
              type="button"
              onClick={() => setShowHint(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E6EC] px-3.5 py-2 text-xs font-medium text-[#525B6B] hover:bg-[#F3F4F6] dark:border-[#243044] dark:text-[#94A3B8]"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              Xem gợi ý
            </button>
          )}
          {!revealed && (
            <button
              type="button"
              onClick={() => setRevealed(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] px-5 py-2 text-xs font-medium text-white hover:bg-[#1D4ED8] dark:bg-[#2563EB]"
            >
              <Eye className="h-3.5 w-3.5" />
              Xem đáp án
            </button>
          )}
        </div>

        {showHint && exercise.hint && (
          <div className="mt-4 rounded-lg bg-[#F8F9FB] px-4 py-2.5 text-center text-xs text-[#525B6B] dark:bg-[#0B0F17] dark:text-[#94A3B8]">
            Gợi ý: {exercise.hint}
          </div>
        )}

        {/* Revealed Answer Panel */}
        {revealed && (
          <div className="mt-6 border-t border-[#E2E6EC] pt-5 dark:border-[#243044]">
            <div className="text-center">
              <div className="text-xs font-medium text-[#525B6B] dark:text-[#94A3B8]">
                Đáp án chuẩn
                {isMultipleChoice && (isOptionCorrect ? ' · Bạn chọn đúng' : ' · Bạn chọn chưa đúng')}
              </div>
              <div className="font-korean mt-1 text-lg font-semibold text-[#111827] dark:text-[#F3F4F6]">
                {exercise.expectedDisplay}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#374151] dark:text-[#CBD5E1]">
                {exercise.explanationVi}
              </p>
              {exercise.contextSentence && (
                <p className="font-korean mt-2 text-xs text-[#525B6B] dark:text-[#94A3B8]">
                  {exercise.contextSentence}
                </p>
              )}
            </div>

            {/* 4-Rating Spaced Repetition Bar */}
            <div className="mt-6">
              <div className="mb-2.5 text-center text-xs text-[#525B6B] dark:text-[#94A3B8]">
                Đánh giá mức độ ghi nhớ của bạn để tính lịch ôn tập tiếp theo:
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {RATING_BUTTONS.map((btn) => (
                  <button
                    key={btn.rating}
                    type="button"
                    onClick={() => handleRate(btn.rating)}
                    className={`flex flex-col items-center rounded-lg border px-3 py-2.5 transition-colors ${btn.cls}`}
                  >
                    <span className="text-sm font-semibold">{btn.label}</span>
                    <span className="text-[11px] opacity-90">{btn.sub}</span>
                    <span className="mt-1 font-mono text-[10px] tabular-nums opacity-80">
                      {intervalPreview[btn.rating]}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
