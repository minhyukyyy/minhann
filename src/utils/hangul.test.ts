import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateNextSRS, computeArchiveMetrics, createInitialSRS, DAY_MS } from './srs';
import {
  auditArchiveIntegrity,
  buildAnalysisCacheKey,
  buildCanonicalKey,
  computePartialCoverage,
  findArchiveDuplicate,
  normalizeGrammarPattern,
  sanitizeSnapshotsForCategory,
} from './archiveMatch';
import { computeContentHash, mergeLocalAndCloudArchive } from './syncMerge';
import { ArchiveItem } from '../types/hangul';
import { POS_COLOR_MAP, SYNTAX_COLOR_MAP, getPosSpec, getSyntaxSpec } from './colorSystem';
import { buildExerciseForItem } from './exercises';
import { buildSeedArchiveItems } from './seedData';
import {
  createInitialStreakState,
  mergeStreakStates,
  normalizeStreakState,
  recordStudyReview,
} from './streak';
import {
  computeSentenceTreeLayout,
  getShortMeaning,
  isGrammaticalPos,
} from './treeLayout';
import {
  extractYouTubeVideoId,
  formatTimestamp,
  isClozeAnswerCorrect,
  parseSubtitleText,
  parseYouTubeTimedTextXml,
} from './shadowingParser';
import { SEED_SENTENCE_ANALYSIS } from './seedData';

test('color system keeps exact warm pastel hex codes for POS and Syntax layers', () => {
  assert.equal(POS_COLOR_MAP.noun.hex, '#6C909E');
  assert.equal(POS_COLOR_MAP.pronoun_det.hex, '#ADCCD1');
  assert.equal(POS_COLOR_MAP.verb.hex, '#9FAF64');
  assert.equal(POS_COLOR_MAP.adjective.hex, '#77C9C5');
  assert.equal(POS_COLOR_MAP.adverb.hex, '#EAAF3E');
  assert.equal(POS_COLOR_MAP.particle.hex, '#F97940');
  assert.equal(POS_COLOR_MAP.ending.hex, '#E8755B');
  assert.equal(POS_COLOR_MAP.affix.hex, '#FEA365');
  assert.equal(POS_COLOR_MAP.auxiliary.hex, '#B2D0B5');
  assert.equal(POS_COLOR_MAP.conjunction.hex, '#D8B69B');
  assert.equal(POS_COLOR_MAP.interjection.hex, '#FFB76D');
  assert.equal(POS_COLOR_MAP.unknown.hex, '#AA695B');

  assert.equal(SYNTAX_COLOR_MAP.root.hex, '#AA695B');
  assert.equal(SYNTAX_COLOR_MAP.topic.hex, '#6C909E');
  assert.equal(SYNTAX_COLOR_MAP.subject.hex, '#77C9C5');
  assert.equal(SYNTAX_COLOR_MAP.object.hex, '#F97940');
  assert.equal(SYNTAX_COLOR_MAP.predicate.hex, '#9FAF64');
  assert.equal(SYNTAX_COLOR_MAP.adverbial.hex, '#EAAF3E');
  assert.equal(SYNTAX_COLOR_MAP.loc_time.hex, '#ADCCD1');
  assert.equal(SYNTAX_COLOR_MAP.complement.hex, '#B9D672');
  assert.equal(SYNTAX_COLOR_MAP.modifier.hex, '#EFA681');
  assert.equal(SYNTAX_COLOR_MAP.subordinate.hex, '#E8755B');
  assert.equal(SYNTAX_COLOR_MAP.connector.hex, '#D9A373');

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

test('tree layout produces bottom-up columns, surface spans, connectors, and phrase pills', () => {
  const sentence = SEED_SENTENCE_ANALYSIS.sentence!;
  const layout = computeSentenceTreeLayout(sentence.morphemes, sentence.parseTree);

  assert.ok(layout.width > 300);
  assert.ok(layout.height > 200);
  assert.equal(layout.columns.length, sentence.morphemes.length);
  assert.ok(layout.surfaceSpans.length >= 2);
  assert.ok(layout.phraseBoxes.length >= 1);
  assert.ok(layout.connectors.length >= 1);

  assert.equal(isGrammaticalPos('particle'), true);
  assert.equal(isGrammaticalPos('ending'), true);
  assert.equal(isGrammaticalPos('affix'), true);
  assert.equal(isGrammaticalPos('verb'), false);
  assert.equal(isGrammaticalPos('noun'), false);

  assert.equal(getShortMeaning('động từ đi lại; di chuyển (khác nhau)'), 'động từ đi lại');
});

test('shadowing parser enforces YouTube URL allowlist and parses SRT/VTT/XML subtitles', () => {
  assert.equal(
    extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'),
    'dQw4w9WgXcQ'
  );
  assert.equal(extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=12'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeVideoId('https://www.youtube.com/shorts/abc123DEF45'), 'abc123DEF45');

  // Reject non-YouTube domains and malformed IDs (SSRF safeguard)
  assert.equal(extractYouTubeVideoId('https://evil.example.com/watch?v=dQw4w9WgXcQ'), null);
  assert.equal(extractYouTubeVideoId('https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ'), null);
  assert.equal(extractYouTubeVideoId('javascript:alert(1)'), null);
  assert.equal(extractYouTubeVideoId('http://169.254.169.254/latest/meta-data'), null);

  assert.equal(formatTimestamp(42), '00:42');
  assert.equal(formatTimestamp(3661), '1:01:01');

  const srt = `1
00:00:05,000 --> 00:00:08,500
안녕하세요!

2
00:00:09,000 --> 00:00:13,000
한국어를 공부해요.`;
  const srtCues = parseSubtitleText(srt);
  assert.equal(srtCues.length, 2);
  assert.equal(srtCues[0].startSec, 5);
  assert.equal(srtCues[0].text, '안녕하세요!');

  const inlineCues = parseSubtitleText('[00:12] 오늘 날씨가 좋아요\n[00:17] 공원에 가요');
  assert.equal(inlineCues.length, 2);
  assert.equal(inlineCues[0].startSec, 12);
  assert.equal(inlineCues[0].endSec, 17);

  const ytCopyCues = parseSubtitleText('0:05\n안녕하세요 여러분\n0:12\n한국어 공부해요');
  assert.equal(ytCopyCues.length, 2);
  assert.equal(ytCopyCues[0].startSec, 5);
  assert.equal(ytCopyCues[0].endSec, 12);
  assert.equal(ytCopyCues[0].text, '안녕하세요 여러분');
  assert.equal(ytCopyCues[1].startSec, 12);
  assert.equal(ytCopyCues[1].text, '한국어 공부해요');

  const xmlCues = parseYouTubeTimedTextXml(
    '<transcript><text start="1.5" dur="2.2">오늘 &amp; 내일</text></transcript>'
  );
  assert.equal(xmlCues.length, 1);
  assert.equal(xmlCues[0].text, '오늘 & 내일');

  const srv3Cues = parseYouTubeTimedTextXml(
    '<body><p t="2500" d="1500"><s>한국어</s> <s>공부</s></p></body>'
  );
  assert.equal(srv3Cues.length, 1);
  assert.equal(srv3Cues[0].startSec, 2.5);
  assert.equal(srv3Cues[0].text, '한국어 공부');

  assert.equal(isClozeAnswerCorrect('갈 거예요.', '갈 거예요'), true);
  assert.equal(isClozeAnswerCorrect('갈거예요', '갈 거예요'), true);
  assert.equal(isClozeAnswerCorrect('먹어요', '갈 거예요'), false);
});

test('P0: grammar particle normalization unifies allomorph variants and keeps homonym senseId distinct', () => {
  assert.equal(normalizeGrammarPattern('을'), '을/를');
  assert.equal(normalizeGrammarPattern('를'), '을/를');
  assert.equal(buildCanonicalKey('grammar', '을'), buildCanonicalKey('grammar', '를'));
  assert.equal(buildCanonicalKey('grammar', '은'), buildCanonicalKey('grammar', '는'));
  assert.equal(buildCanonicalKey('grammar', '이'), buildCanonicalKey('grammar', '가'));
  assert.equal(buildCanonicalKey('grammar', '과'), buildCanonicalKey('grammar', '와'));

  // Legacy #sense- suffix stripped from canonicalKey
  assert.equal(buildCanonicalKey('vocabulary', '배#sense-ship'), 'vocabulary:배');

  const now = 1_700_000_000_000;
  const archiveWithSense: ArchiveItem[] = [
    {
      id: 'sense-pear',
      canonicalKey: 'vocabulary:배',
      senseId: 'sense-fruit',
      category: 'vocabulary',
      title: '배',
      korean: '배',
      dictionaryForm: '배',
      meaningVi: 'Quả lê',
      explanationVi: 'Trái cây ngọt',
      topikLevel: 1,
      topic: 'Ăn uống',
      folder: 'Chung',
      tags: [],
      importance: 2,
      notes: '',
      examples: [],
      srs: createInitialSRS(now, true),
      createdAt: now,
      updatedAt: now,
    },
  ];

  // Different senseId must NOT match existing record
  const diffSense = findArchiveDuplicate(archiveWithSense, {
    category: 'vocabulary',
    dictionaryForm: '배',
    korean: '배',
    meaningVi: 'Con tàu',
    senseId: 'sense-ship',
  });
  assert.equal(diffSense.state, 'none');

  // Same senseId matches strictly
  const sameSense = findArchiveDuplicate(archiveWithSense, {
    category: 'vocabulary',
    dictionaryForm: '배',
    korean: '배',
    meaningVi: 'Quả lê giòn',
    senseId: 'sense-fruit',
  });
  assert.equal(sameSense.state, 'exact');
});

test('P0: sanitizeSnapshotsForCategory strips incompatible snapshots and auditArchiveIntegrity flags all anomalies', () => {
  const now = 1_700_000_000_000;
  const fakeWord = {
    id: 'w1',
    word: '은',
    dictionaryForm: '은',
    romanization: '',
    pos: 'particle' as const,
    posLabelVi: 'Trợ từ',
    meaningVi: 'Trợ từ chủ đề',
    meaningEn: '',
    detailedExplanationVi: 'Dùng gắn sau danh từ.',
    examples: [],
    topikLevel: 1,
  };
  const fakeGrammar = {
    id: 'g1',
    name: 'Trợ từ chủ đề',
    pattern: '은/는',
    formula: 'N + 은/는',
    meaningVi: 'Thì, là',
    meaningEn: '',
    usageVi: 'Đánh dấu chủ đề',
    attachmentRulesVi: 'Có patchim + 은',
    examples: [],
    topikLevel: 1,
  };

  const cleanedGrammar = sanitizeSnapshotsForCategory('grammar', {
    wordSnapshot: fakeWord,
    grammarSnapshot: fakeGrammar,
  });
  assert.equal(cleanedGrammar.wordSnapshot, undefined);
  assert.ok(cleanedGrammar.grammarSnapshot);

  const corrupted: ArchiveItem[] = [
    {
      id: 'bad-multi',
      canonicalKey: 'grammar:은#sense-123',
      category: 'grammar',
      title: '은',
      korean: '은',
      dictionaryForm: '은',
      meaningVi: 'Trợ từ',
      explanationVi: '',
      topikLevel: 1,
      topic: 'Chung',
      folder: 'Chung',
      tags: [],
      importance: 2,
      notes: '',
      examples: [],
      wordSnapshot: fakeWord,
      grammarSnapshot: fakeGrammar,
      srs: createInitialSRS(now, true),
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'dup-1',
      canonicalKey: 'grammar:을/를',
      category: 'grammar',
      title: '를',
      korean: '를',
      dictionaryForm: '를',
      meaningVi: 'Tân ngữ',
      explanationVi: '',
      topikLevel: 1,
      topic: 'Chung',
      folder: 'Chung',
      tags: [],
      importance: 2,
      notes: '',
      examples: [],
      srs: createInitialSRS(now, true),
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'dup-2',
      canonicalKey: 'grammar:을를',
      category: 'grammar',
      title: '을',
      korean: '을',
      dictionaryForm: '을',
      meaningVi: 'Tân ngữ',
      explanationVi: '',
      topikLevel: 1,
      topic: 'Chung',
      folder: 'Chung',
      tags: [],
      importance: 2,
      notes: '',
      examples: [],
      srs: createInitialSRS(now, true),
      createdAt: now,
      updatedAt: now,
    },
  ];

  const report = auditArchiveIntegrity(corrupted);
  assert.equal(report.total, 3);
  assert.equal(report.withWordSnapshot, 1);
  assert.equal(report.withGrammarSnapshot, 1);
  assert.equal(report.incompatibleMultipleSnapshots.length, 1);
  assert.equal(report.categoryMismatch.length, 1);
  assert.equal(report.invalidCanonicalKey.length, 2);
  assert.equal(report.duplicates.length, 1);
  assert.equal(report.missingSnapshot.length, 2);
});

test('P2: mergeLocalAndCloudArchive preserves local-only items, respects tombstones, and prefers higher version', () => {
  const base = createInitialSRS(1000, true);
  const makeItem = (id: string, korean: string, updatedAt: number, currentVersion = 1): ArchiveItem => ({
    id,
    canonicalKey: `vocabulary:${korean}`,
    category: 'vocabulary',
    title: korean,
    korean,
    dictionaryForm: korean,
    meaningVi: korean,
    explanationVi: '',
    topikLevel: 1,
    topic: 'Chung',
    folder: 'Chung',
    tags: [],
    importance: 2,
    notes: '',
    examples: [],
    currentVersion,
    srs: base,
    createdAt: 1000,
    updatedAt,
  });

  const local = [
    makeItem('local-only', '사과', 5000, 1),
    makeItem('shared', '학교', 4000, 3), // higher version wins over newer timestamp? yes, v3 > v2
    makeItem('deleted-offline', '우유', 2000, 1),
  ];
  const cloud = [
    makeItem('cloud-only', '바다', 6000, 1),
    makeItem('shared', '학교(old)', 9000, 2),
    makeItem('deleted-offline', '우유', 2500, 1),
  ];
  const tombstones = [{ id: 'deleted-offline', deletedAt: 3000 }];

  const res = mergeLocalAndCloudArchive(local, cloud, tombstones, new Set());
  const ids = res.merged.map((x) => x.id).sort();
  assert.deepEqual(ids, ['cloud-only', 'local-only', 'shared']);
  assert.equal(res.merged.find((x) => x.id === 'shared')?.korean, '학교');
  assert.deepEqual(res.toDeleteFromCloud, ['deleted-offline']);
  assert.deepEqual(
    res.toPushToCloud.map((x) => x.id).sort(),
    ['local-only', 'shared']
  );
});

test('P3: buildAnalysisCacheKey versions cache by promptVersion, schemaVersion, category, and senseId', () => {
  const k1 = buildAnalysisCacheKey({
    canonicalKey: 'vocabulary:공부하다',
    category: 'vocabulary',
    senseId: 'default',
    promptVersion: 'v2',
    schemaVersion: '2',
  });
  const k2 = buildAnalysisCacheKey({
    canonicalKey: 'vocabulary:공부하다',
    category: 'vocabulary',
    senseId: 'default',
    promptVersion: 'v3',
    schemaVersion: '2',
  });
  const k3 = buildAnalysisCacheKey({
    canonicalKey: 'vocabulary:공부하다',
    category: 'vocabulary',
    senseId: 'sense-2',
    promptVersion: 'v2',
    schemaVersion: '2',
  });
  assert.notEqual(k1, k2);
  assert.notEqual(k1, k3);
  assert.notEqual(computeContentHash('a'), computeContentHash('b'));
});
