import { ArchiveItem, MasteryStatus, ReviewRating, SRSState } from '../types/hangul';

export const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Recommended 5-step initial spaced repetition ladder (in days)
 * Dynamically modulated afterward by FSRS-inspired stability & ease factors.
 */
export const INITIAL_LADDER_DAYS = [1, 3, 7, 14, 30] as const;

export function createInitialSRS(now: number = Date.now(), dueImmediately = true): SRSState {
  return {
    intervalDays: 0,
    easeFactor: 2.5,
    repetitions: 0,
    lapses: 0,
    nextReviewAt: dueImmediately ? now : now + INITIAL_LADDER_DAYS[0] * DAY_MS,
    stepIndex: 0,
    stability: 1.0,
    mastery: 'new',
    totalReviews: 0,
    correctReviews: 0,
  };
}

export interface ReviewContext {
  rating: ReviewRating;
  responseTimeMs?: number;
  usedHint?: boolean;
  now?: number;
}

/**
 * Pure FSRS-inspired scheduler computing the next interval, ease, stability, and mastery status.
 * Incorporates rating, response time penalty/bonus, and hint penalty.
 */
export function calculateNextSRS(prev: SRSState, ctx: ReviewContext): SRSState {
  const now = ctx.now ?? Date.now();
  const responseTimeMs = Math.max(0, ctx.responseTimeMs ?? 5000);
  const usedHint = Boolean(ctx.usedHint);

  let ease = prev.easeFactor;
  let reps = prev.repetitions;
  let lapses = prev.lapses;
  let stepIndex = prev.stepIndex;
  let stability = prev.stability;
  let intervalDays = prev.intervalDays;

  // Modulate slightly if user needed hints or took noticeably long (>15s) or answered fast (<4s)
  const hintMultiplier = usedHint ? 0.8 : 1.0;
  const speedMultiplier =
    responseTimeMs < 4000 && !usedHint ? 1.1 : responseTimeMs > 18000 ? 0.9 : 1.0;

  if (ctx.rating === 'again') {
    lapses += 1;
    reps = 0;
    stepIndex = 0;
    ease = Math.max(1.3, Number((ease - 0.2).toFixed(2)));
    stability = Math.max(0.5, Number((stability * 0.45).toFixed(2)));
    intervalDays = 0.25; // Review again in ~6 hours
  } else if (ctx.rating === 'hard') {
    ease = Math.max(1.3, Number((ease - 0.12).toFixed(2)));
    if (reps === 0) {
      intervalDays = 0.5; // 12 hours for Hard on a brand-new item (distinct from Good = 1 day)
      stepIndex = 0;
    } else {
      const base = Math.max(1, prev.intervalDays || INITIAL_LADDER_DAYS[Math.min(stepIndex, INITIAL_LADDER_DAYS.length - 1)]);
      intervalDays = Math.max(1, Math.round(base * 1.2 * hintMultiplier));
    }
    reps += 1;
    stability = Number((Math.max(1, stability) * 1.18 * hintMultiplier).toFixed(2));
  } else if (ctx.rating === 'good') {
    reps += 1;
    if (stepIndex < INITIAL_LADDER_DAYS.length) {
      const ladderVal = INITIAL_LADDER_DAYS[stepIndex];
      intervalDays = Math.max(1, Math.round(ladderVal * hintMultiplier * speedMultiplier));
      stepIndex += 1;
    } else {
      const base = Math.max(30, prev.intervalDays);
      intervalDays = Math.max(1, Math.round(base * ease * hintMultiplier * speedMultiplier));
    }
    stability = Number((Math.max(1, stability) * (1.6 + (ease - 2.0) * 0.35) * hintMultiplier).toFixed(2));
    ease = Math.min(3.2, Number((ease + (usedHint ? -0.02 : 0.02)).toFixed(2)));
  } else {
    // easy
    reps += 1;
    ease = Math.min(3.5, Number((ease + 0.15).toFixed(2)));
    if (stepIndex < INITIAL_LADDER_DAYS.length) {
      const nextStep = Math.min(INITIAL_LADDER_DAYS.length - 1, stepIndex + 1);
      const ladderVal = INITIAL_LADDER_DAYS[nextStep];
      intervalDays = Math.max(2, Math.round(ladderVal * 1.25 * hintMultiplier * speedMultiplier));
      stepIndex = Math.min(INITIAL_LADDER_DAYS.length, stepIndex + 2);
    } else {
      const base = Math.max(30, prev.intervalDays);
      intervalDays = Math.max(2, Math.round(base * ease * 1.3 * hintMultiplier * speedMultiplier));
    }
    stability = Number((Math.max(1.5, stability) * 2.2 * hintMultiplier).toFixed(2));
  }

  // Cap interval reasonably at 365 days
  intervalDays = Math.min(365, intervalDays);

  let mastery: MasteryStatus = 'learning';
  if (ctx.rating !== 'again' && (intervalDays >= 14 || reps >= 4)) {
    mastery = 'mastered';
  } else if (reps === 0 && prev.totalReviews === 0) {
    mastery = 'new';
  }

  const totalReviews = prev.totalReviews + 1;
  const correctReviews = prev.correctReviews + (ctx.rating === 'again' ? 0 : 1);
  const averageResponseMs = prev.averageResponseMs
    ? Math.round((prev.averageResponseMs * prev.totalReviews + responseTimeMs) / totalReviews)
    : Math.round(responseTimeMs);

  return {
    intervalDays,
    easeFactor: ease,
    repetitions: reps,
    lapses,
    nextReviewAt: now + Math.round(intervalDays * DAY_MS),
    lastReviewedAt: now,
    lastRating: ctx.rating,
    stepIndex,
    stability,
    mastery,
    totalReviews,
    correctReviews,
    averageResponseMs,
  };
}

export function isDueForReview(item: ArchiveItem, now: number = Date.now()): boolean {
  return item.srs.nextReviewAt <= now;
}

export function formatIntervalLabelVi(days: number): string {
  if (days < 1) {
    const hours = Math.max(1, Math.round(days * 24));
    return `${hours} giờ`;
  }
  if (days === 1) return '1 ngày';
  if (days < 30) return `${days} ngày`;
  const months = Math.round((days / 30) * 10) / 10;
  return months === 1 ? '1 tháng' : `${months} tháng`;
}

export function previewNextIntervals(prev: SRSState): Record<ReviewRating, string> {
  const ratings: ReviewRating[] = ['again', 'hard', 'good', 'easy'];
  return ratings.reduce(
    (acc, rating) => {
      const next = calculateNextSRS(prev, { rating, responseTimeMs: 5000, usedHint: false });
      acc[rating] = formatIntervalLabelVi(next.intervalDays);
      return acc;
    },
    {} as Record<ReviewRating, string>
  );
}

export function computeArchiveMetrics(items: ArchiveItem[], now: number = Date.now()) {
  const dueItems = items.filter((item) => isDueForReview(item, now));
  const counts = {
    total: items.length,
    vocabulary: 0,
    grammar: 0,
    sentence: 0,
    phrase: 0,
    comparison: 0,
    dueTotal: dueItems.length,
    dueVocabulary: 0,
    dueGrammar: 0,
    dueSentence: 0,
    duePhrase: 0,
    dueComparison: 0,
    newCount: 0,
    learningCount: 0,
    masteredCount: 0,
    retentionRate: 0,
  };

  let totalReviews = 0;
  let correctReviews = 0;

  for (const item of items) {
    counts[item.category] += 1;
    if (item.srs.mastery === 'new') counts.newCount += 1;
    else if (item.srs.mastery === 'learning') counts.learningCount += 1;
    else counts.masteredCount += 1;

    totalReviews += item.srs.totalReviews;
    correctReviews += item.srs.correctReviews;

    if (isDueForReview(item, now)) {
      if (item.category === 'vocabulary') counts.dueVocabulary += 1;
      else if (item.category === 'grammar') counts.dueGrammar += 1;
      else if (item.category === 'sentence') counts.dueSentence += 1;
      else if (item.category === 'phrase') counts.duePhrase += 1;
      else if (item.category === 'comparison') counts.dueComparison += 1;
    }
  }

  counts.retentionRate =
    totalReviews > 0
      ? Math.round((correctReviews / totalReviews) * 100)
      : counts.total > 0
        ? Math.round((counts.masteredCount / counts.total) * 100)
        : 0;

  return counts;
}
