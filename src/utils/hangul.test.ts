import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateNextSRS, computeArchiveMetrics, createInitialSRS, DAY_MS } from './srs';
import { buildCanonicalKey, computePartialCoverage, findArchiveDuplicate } from './archiveMatch';
import { POS_COLOR_MAP, SYNTAX_COLOR_MAP, getPosSpec, getSyntaxSpec } from './colorSystem';
import { buildExerciseForItem } from './exercises';
import { buildSeedArchiveItems } from './seedData';
import {
  createInitialStreakState,
  mergeStreakStates,
  normalizeStreakState,
  recordStudyReview,
} from './streak';

test('color system keeps exact required hex codes for POS and Syntax layers', () => {
  assert.equal(POS_COLOR_MAP.noun.hex, '#2563EB');
  assert.equal(POS_COLOR_MAP.pronoun_det.hex, '#0891B2');
  assert.equal(POS_COLOR_MAP.verb.hex, '#16A34A');
  assert.equal(POS_COLOR_MAP.adjective.hex, '#0D9488');
  assert.equal(POS_COLOR_MAP.adverb.hex, '#D97706');
  assert.equal(POS_COLOR_MAP.particle.hex, '#7C3AED');
  assert.equal(POS_COLOR_MAP.ending.hex, '#DB2777');
  assert.equal(POS_COLOR_MAP.affix.hex, '#EA580C');
  assert.equal(POS_COLOR_MAP.auxiliary.hex, '#4F46E5');
  assert.equal(POS_COLOR_MAP.conjunction.hex, '#64748B');
  assert.equal(POS_COLOR_MAP.interjection.hex, '#A16207');
  assert.equal(POS_COLOR_MAP.unknown.hex, '#DC2626');

  assert.equal(SYNTAX_COLOR_MAP.root.hex, '#475569');
  assert.equal(SYNTAX_COLOR_MAP.topic.hex, '#2563EB');
  assert.equal(SYNTAX_COLOR_MAP.subject.hex, '#0891B2');
  assert.equal(SYNTAX_COLOR_MAP.object.hex, '#7C3AED');
  assert.equal(SYNTAX_COLOR_MAP.predicate.hex, '#16A34A');
  assert.equal(SYNTAX_COLOR_MAP.adverbial.hex, '#D97706');
  assert.equal(SYNTAX_COLOR_MAP.loc_time.hex, '#0EA5E9');
  assert.equal(SYNTAX_COLOR_MAP.complement.hex, '#4F46E5');
  assert.equal(SYNTAX_COLOR_MAP.modifier.hex, '#0D9488');
  assert.equal(SYNTAX_COLOR_MAP.subordinate.hex, '#DB2777');
  assert.equal(SYNTAX_COLOR_MAP.connector.hex, '#64748B');

  assert.equal(getPosSpec('invalid_pos').key, 'unknown');
  assert.equal(getSyntaxSpec('invalid_role').key, 'root');
});

test('SRS scheduler follows 1/3/7/14/30 initial ladder and penalizes again/hints', () => {
  const baseTime = 1_700_000_000_000;
  let state = createInitialSRS(baseTime, true);

  state = calculateNextSRS(state, { rating: 'good', responseTimeMs: 5000, usedHint: false, now: baseTime });
  assert.equal(state.intervalDays, 1);
  assert.equal(state.mastery, 'learning');

  state = calculateNextSRS(state, { rating: 'good', responseTimeMs: 5000, usedHint: false, now: baseTime + DAY_MS });
  assert.equal(state.intervalDays, 3);

  state = calculateNextSRS(state, { rating: 'good', responseTimeMs: 5000, usedHint: false, now: baseTime + DAY_MS * 4 });
  assert.equal(state.intervalDays, 7);

  state = calculateNextSRS(state, { rating: 'good', responseTimeMs: 5000, usedHint: false, now: baseTime + DAY_MS * 11 });
  assert.equal(state.intervalDays, 14);
  assert.equal(state.mastery, 'mastered');

  // Lapse shortens interval sharply
  const lapsed = calculateNextSRS(state, { rating: 'again', responseTimeMs: 8000, usedHint: true, now: baseTime + DAY_MS * 25 });
  assert.ok(lapsed.intervalDays < 1);
  assert.equal(lapsed.repetitions, 0);
  assert.equal(lapsed.lapses, 1);
});

test('SRS adjusts interval downward when hint is used', () => {
  const state = createInitialSRS(0, true);
  const noHint = calculateNextSRS(state, { rating: 'easy', responseTimeMs: 3000, usedHint: false, now: 0 });
  const withHint = calculateNextSRS(state, { rating: 'easy', responseTimeMs: 3000, usedHint: true, now: 0 });
  assert.ok(withHint.intervalDays < noHint.intervalDays);
});

test('canonical key & duplicate detector catch conjugated verbs and grammar notation variants', () => {
  assert.equal(
    buildCanonicalKey('grammar', 'V + -(으)ㄹ 수 있다'),
    buildCanonicalKey('grammar', '-(으)ㄹ수있다')
  );

  const archive = buildSeedArchiveItems(1_700_000_000_000);

  // Conjugated form 공부했어요 matched against archived dictionary form 공부하다
  const verbMatch = findArchiveDuplicate(archive, {
    category: 'vocabulary',
    dictionaryForm: '공부하다',
    korean: '공부했어요',
    meaningVi: 'Học tập tiếng Hàn',
    examples: [{ korean: '어제 도서관에서 공부했어요.', vietnamese: 'Hôm qua tôi đã học ở thư viện.' }],
  });
  assert.equal(verbMatch.state, 'exact');
  if (verbMatch.state === 'exact') {
    assert.equal(verbMatch.existing.korean, '공부하다');
    assert.equal(verbMatch.hasNewExample, true);
  }

  // Grammar pattern variant
  const grammarMatch = findArchiveDuplicate(archive, {
    category: 'grammar',
    dictionaryForm: 'V + (으)ㄹ 수 있다',
    korean: '할 수 있어요',
    meaningVi: 'Có thể làm gì đó',
  });
  assert.equal(grammarMatch.state, 'exact');

  // Homonym detection with distinct meaning
  const homonymMatch = findArchiveDuplicate(archive, {
    category: 'vocabulary',
    dictionaryForm: '공부하다',
    korean: '공부하다',
    meaningVi: 'Đục đẽo gỗ đá cổ',
  });
  assert.equal(homonymMatch.state, 'homonym_possible');

  // Partial coverage check
  const coverage = computePartialCoverage(
    archive,
    [
      { dictionaryForm: '공부하다', meaningVi: 'Học' },
      { dictionaryForm: '도서관', meaningVi: 'Thư viện' },
    ],
    [{ pattern: '-(으)ㄹ 수 있다', meaningVi: 'Có thể' }]
  );
  assert.equal(coverage.totalDetected, 3);
  assert.equal(coverage.totalSaved, 2);
});

test('archive metrics and exercise generator produce valid structured data', () => {
  const now = 1_700_000_000_000;
  const archive = buildSeedArchiveItems(now);
  const metrics = computeArchiveMetrics(archive, now);
  assert.equal(metrics.total, 5);
  assert.equal(metrics.dueTotal, 3);
  assert.equal(metrics.masteredCount, 1);

  const vocabExercise = buildExerciseForItem(archive[0], archive, 1);
  assert.equal(vocabExercise.kind, 'multiple_choice');
  assert.ok(vocabExercise.options && vocabExercise.options.length === 4);
  assert.ok(vocabExercise.options?.includes(archive[0].meaningVi));

  const sentenceExercise = buildExerciseForItem(archive[2], archive, 1);
  assert.equal(sentenceExercise.kind, 'word_order');
  assert.ok(sentenceExercise.wordBank && sentenceExercise.wordBank.length > 3);
});

test('streak tracker increments when daily goal met and resets after missed day', () => {
  const day1 = new Date(2026, 5, 1, 10, 0).getTime();
  const day2 = new Date(2026, 5, 2, 10, 0).getTime();
  const day4 = new Date(2026, 5, 4, 10, 0).getTime();

  let state = createInitialStreakState(3, day1);
  state = recordStudyReview(state, day1);
  state = recordStudyReview(state, day1);
  assert.equal(state.todayCount, 2);
  assert.equal(state.streakCount, 0);

  // Hitting daily goal on day 1 starts streak = 1
  state = recordStudyReview(state, day1);
  assert.equal(state.todayCount, 3);
  assert.equal(state.streakCount, 1);

  // Extra review same day doesn't double-increment streak
  state = recordStudyReview(state, day1);
  assert.equal(state.streakCount, 1);

  // Day 2 reaching goal advances streak to 2
  state = recordStudyReview(state, day2);
  state = recordStudyReview(state, day2);
  state = recordStudyReview(state, day2);
  assert.equal(state.streakCount, 2);
  assert.equal(state.longestStreak, 2);

  // Skipping day 3 resets active streak to 0 while keeping longestStreak
  const afterGap = normalizeStreakState(state, day4);
  assert.equal(afterGap.streakCount, 0);
  assert.equal(afterGap.longestStreak, 2);
  assert.equal(afterGap.todayCount, 0);

  // Merging local and cloud keeps highest progress
  const merged = mergeStreakStates(
    { ...state, todayCount: 4, dailyGoal: 10 },
    { ...state, todayCount: 2, dailyGoal: 15 },
    day2
  );
  assert.equal(merged.todayCount, 4);
  assert.equal(merged.dailyGoal, 15);
});
