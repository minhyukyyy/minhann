export interface StreakState {
  dailyGoal: number;
  streakCount: number;
  longestStreak: number;
  lastStudyDate: string; // YYYY-MM-DD in local time, '' if never
  todayDate: string; // YYYY-MM-DD in local time
  todayCount: number;
}

export const DAILY_GOAL_OPTIONS = [5, 10, 15, 20, 30] as const;

const STORAGE_KEY = 'hangul_ai_streak_v1';

export function getLocalDateKey(now: number = Date.now()): string {
  const d = new Date(now);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDayDiff(fromDate: string, toDate: string): number {
  if (!fromDate || !toDate) return Number.POSITIVE_INFINITY;
  const [y1, m1, d1] = fromDate.split('-').map(Number);
  const [y2, m2, d2] = toDate.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / (24 * 60 * 60 * 1000));
}

export function createInitialStreakState(
  dailyGoal = 10,
  now: number = Date.now()
): StreakState {
  return {
    dailyGoal: Math.min(200, Math.max(1, Math.round(dailyGoal))),
    streakCount: 0,
    longestStreak: 0,
    lastStudyDate: '',
    todayDate: getLocalDateKey(now),
    todayCount: 0,
  };
}

/**
 * Normalizes streak state when a new calendar day starts or after missed days.
 */
export function normalizeStreakState(state: StreakState, now: number = Date.now()): StreakState {
  const today = getLocalDateKey(now);
  const todayCount = state.todayDate === today ? Math.max(0, state.todayCount) : 0;
  let streakCount = Math.max(0, state.streakCount);

  if (state.lastStudyDate) {
    const gap = getDayDiff(state.lastStudyDate, today);
    if (gap > 1) {
      streakCount = 0;
    }
  }

  return {
    ...state,
    dailyGoal: Math.min(200, Math.max(1, Math.round(state.dailyGoal || 10))),
    todayDate: today,
    todayCount,
    streakCount,
    longestStreak: Math.max(streakCount, Math.max(0, state.longestStreak || 0)),
  };
}

/**
 * Advances today's review count and updates the streak once the daily goal is met.
 */
export function recordStudyReview(state: StreakState, now: number = Date.now()): StreakState {
  const normalized = normalizeStreakState(state, now);
  const today = normalized.todayDate;
  const nextTodayCount = normalized.todayCount + 1;

  let nextStreak = normalized.streakCount;
  let nextLastStudyDate = normalized.lastStudyDate;

  if (nextTodayCount >= normalized.dailyGoal && normalized.lastStudyDate !== today) {
    const gap = getDayDiff(normalized.lastStudyDate, today);
    nextStreak = gap === 1 ? normalized.streakCount + 1 : 1;
    nextLastStudyDate = today;
  }

  return {
    ...normalized,
    todayCount: nextTodayCount,
    streakCount: nextStreak,
    longestStreak: Math.max(normalized.longestStreak, nextStreak),
    lastStudyDate: nextLastStudyDate,
  };
}

/**
 * Merges a local streak state and a cloud streak state conservatively, keeping the highest progress.
 */
export function mergeStreakStates(local: StreakState, cloud: StreakState, now: number = Date.now()): StreakState {
  const l = normalizeStreakState(local, now);
  const c = normalizeStreakState(cloud, now);
  const today = getLocalDateKey(now);
  const todayCount = Math.max(
    l.todayDate === today ? l.todayCount : 0,
    c.todayDate === today ? c.todayCount : 0
  );
  const lastStudyDate =
    l.lastStudyDate >= c.lastStudyDate ? l.lastStudyDate : c.lastStudyDate;
  const streakCount = Math.max(l.streakCount, c.streakCount);
  return {
    dailyGoal: c.dailyGoal || l.dailyGoal || 10,
    todayDate: today,
    todayCount,
    streakCount,
    longestStreak: Math.max(l.longestStreak, c.longestStreak, streakCount),
    lastStudyDate,
  };
}

export function loadLocalStreakState(): StreakState {
  if (typeof window === 'undefined') return createInitialStreakState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialStreakState();
    const parsed = JSON.parse(raw) as Partial<StreakState>;
    return normalizeStreakState({
      dailyGoal: typeof parsed.dailyGoal === 'number' ? parsed.dailyGoal : 10,
      streakCount: typeof parsed.streakCount === 'number' ? parsed.streakCount : 0,
      longestStreak: typeof parsed.longestStreak === 'number' ? parsed.longestStreak : 0,
      lastStudyDate: typeof parsed.lastStudyDate === 'string' ? parsed.lastStudyDate : '',
      todayDate: typeof parsed.todayDate === 'string' ? parsed.todayDate : getLocalDateKey(),
      todayCount: typeof parsed.todayCount === 'number' ? parsed.todayCount : 0,
    });
  } catch {
    return createInitialStreakState();
  }
}

export function saveLocalStreakState(state: StreakState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}
