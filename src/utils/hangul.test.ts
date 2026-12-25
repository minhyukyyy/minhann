import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateNextSRS, computeArchiveMetrics, createInitialSRS, DAY_MS } from './srs';
import {
  auditArchiveIntegrity,
  buildAnalysisCacheKey,
  buildAutoArchiveItemFromDraft,
  buildCanonicalKey,
  computePartialCoverage,
  findArchiveDuplicate,
  mergeDeduplicatedExamples,
  normalizeGrammarPattern,
  resolveLinkedSentenceKnowledge,
  sanitizeSnapshotsForCategory,
} from './archiveMatch';
import {
  buildCompactStructuralResult,
  classifyInputKind,
  mergeClauseAnalyses,
  splitParagraphSentences,
  splitSentenceIntoClauses,
  validateStructuralResult,
} from './longTextProcessor';
import { computeContentHash, mergeLocalAndCloudArchive } from './syncMerge';
import {
  applySchemaUpgrade,
  DB_VERSION,
  LEGACY_STORE_REVISIONS,
  mergeBackupArchiveItems,
  UpgradeableDatabase,
  validateBackupPayload,
} from './archiveDb';
import { extractJsonObjectSafe, isJsonTruncated } from './jsonGuard';
import { AnalysisResult, ArchiveItem } from '../types/hangul';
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

test('P2: mergeLocalAndCloudArchive preserves local-only items, respects tombstones, and resolves by updatedAt', () => {
  const base = createInitialSRS(1000, true);
  const makeItem = (id: string, korean: string, updatedAt: number): ArchiveItem => ({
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
    importance: 1,
    notes: '',
    examples: [],
    srs: base,
    createdAt: 1000,
    updatedAt,
  });

  const local = [
    makeItem('local-only', '사과', 5000),
    makeItem('shared-local-newer', '학교', 9000),
    makeItem('shared-cloud-newer', '도서관(old)', 4000),
    makeItem('shared-tie-pending', '커피(local)', 7000),
    makeItem('deleted-offline', '우유', 2000),
  ];
  const cloud = [
    makeItem('cloud-only', '바다', 6000),
    makeItem('shared-local-newer', '학교(old)', 4000),
    makeItem('shared-cloud-newer', '도서관', 8000),
    makeItem('shared-tie-pending', '커피(cloud)', 7000),
    makeItem('deleted-offline', '우유', 2500),
  ];
  const tombstones = [{ id: 'deleted-offline', deletedAt: 3000 }];
  const pending = new Set(['shared-tie-pending', 'shared-cloud-newer']);

  const res = mergeLocalAndCloudArchive(local, cloud, tombstones, pending);
  const ids = res.merged.map((x) => x.id).sort();
  assert.deepEqual(ids, [
    'cloud-only',
    'local-only',
    'shared-cloud-newer',
    'shared-local-newer',
    'shared-tie-pending',
  ]);
  assert.equal(res.merged.find((x) => x.id === 'shared-local-newer')?.korean, '학교');
  assert.equal(res.merged.find((x) => x.id === 'shared-cloud-newer')?.korean, '도서관');
  assert.equal(res.merged.find((x) => x.id === 'shared-tie-pending')?.korean, '커피(local)');
  assert.equal(res.conflicts.length, 1);
  assert.equal(res.conflicts[0].itemId, 'shared-cloud-newer');
  assert.deepEqual(res.toDeleteFromCloud, ['deleted-offline']);
  assert.deepEqual(
    res.toPushToCloud.map((x) => x.id).sort(),
    ['local-only', 'shared-local-newer', 'shared-tie-pending']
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

test('Đợt 2: longTextProcessor classifies input, preserves paragraph offsets, and splits >3,500-char sentence on clause boundaries', () => {
  assert.equal(classifyInputKind('공부하다'), 'word_or_phrase');
  assert.equal(classifyInputKind('오늘 날씨가 정말 좋아요.'), 'single_sentence');

  const paragraph = '오늘 아침에 일찍 일어났습니다. 따뜻한 커피를 마셨어요!\n그리고 한국어를 공부했습니다?';
  assert.equal(classifyInputKind(paragraph), 'paragraph');
  const spans = splitParagraphSentences(paragraph);
  assert.equal(spans.length, 3);
  for (const s of spans) {
    assert.equal(paragraph.slice(s.startOffset, s.endOffset), s.original);
  }

  // Construct a single complex Korean sentence strictly > 3,500 characters (no terminal period inside)
  const clauseUnit =
    '오늘 아침부터 친구들과 함께 도서관에서 한국어 문법과 어휘를 열심히 공부했기 때문에, ';
  const longSentence = `${clauseUnit.repeat(85)}마침내 시험에서 아주 좋은 결과를 얻을 수 있었습니다.`;
  assert.ok(longSentence.length > 3500, `Expected > 3500 chars, got ${longSentence.length}`);
  assert.equal(classifyInputKind(longSentence), 'long_complex_sentence');

  const clauses = splitSentenceIntoClauses(longSentence);
  assert.ok(clauses.length >= 9);
  for (const cl of clauses) {
    assert.equal(longSentence.slice(cl.startOffset, cl.endOffset), cl.original);
    assert.ok(cl.original.length > 0 && cl.original.length <= 420);
    // Must not start with broken comma or lose connective words
    assert.ok(!cl.original.startsWith(','));
  }

  // Verify no content lost between clauses when joined
  const reconstructedLen = clauses.reduce((sum, c) => sum + c.original.replace(/\s+/g, '').length, 0);
  const originalNonWsLen = longSentence.replace(/\s+/g, '').length;
  assert.equal(reconstructedLen, originalNonWsLen);
});

test('Đợt 2: mergeClauseAnalyses builds ONE unified parseTree, handles partial failure, and validateStructuralResult rejects partial results', () => {
  const original = '비가 많이 왔지만, 우리는 공원에 갔어요.';
  const clauses = [
    { id: 'clause-1', startOffset: 0, endOffset: 10, original: '비가 많이 왔지만,' },
    { id: 'clause-2', startOffset: 11, endOffset: original.length, original: '우리는 공원에 갔어요.' },
  ];

  const makeClauseResult = (text: string, vi: string): AnalysisResult => ({
    id: `c-${vi}`,
    inputRaw: text,
    detectedLanguage: 'Korean',
    contentType: 'sentence',
    contentTypeLabelVi: 'Câu hoàn chỉnh',
    confidence: 'high',
    sentence: {
      original: text,
      naturalTranslationVi: vi,
      literalTranslationVi: vi,
      romanization: '',
      actualPronunciation: '',
      topikLevel: 2,
      morphemes: [
        {
          id: 'm1',
          text: text.split(' ')[0],
          surfaceWord: text.split(' ')[0],
          baseForm: text.split(' ')[0],
          pos: 'noun',
          posLabelVi: 'Danh từ',
          posLabelEn: 'Noun',
          meaningVi: 'chủ ngữ',
          functionVi: 'chủ ngữ',
          explanationVi: 'Danh từ chỉ chủ thể',
          surfaceIndex: 0,
        },
        {
          id: 'm2',
          text: text.split(' ')[1] || '가요',
          surfaceWord: text.split(' ')[1] || '가요',
          baseForm: '가다',
          pos: 'verb',
          posLabelVi: 'Động từ',
          posLabelEn: 'Verb',
          meaningVi: 'hành động',
          functionVi: 'vị ngữ',
          explanationVi: 'Động từ chính',
          surfaceIndex: 1,
        },
      ],
      parseTree: {
        id: 'node-root',
        labelVi: 'Mệnh đề',
        labelEn: 'Clause',
        role: 'root',
        koreanText: text,
        meaningVi: vi,
        functionVi: 'cấu trúc',
        morphemeIds: ['m1', 'm2'],
        children: [
          {
            id: 'np1',
            labelVi: 'Chủ ngữ',
            labelEn: 'Subject',
            role: 'subject',
            koreanText: text.split(' ')[0],
            meaningVi: 'chủ ngữ',
            functionVi: 'chủ ngữ',
            morphemeIds: ['m1'],
          },
          {
            id: 'vp1',
            labelVi: 'Vị ngữ',
            labelEn: 'Predicate',
            role: 'predicate',
            koreanText: text.split(' ')[1] || '가요',
            meaningVi: 'vị ngữ',
            functionVi: 'vị ngữ',
            morphemeIds: ['m2'],
          },
        ],
      },
    },
    vocabularyList: [
      {
        id: `w-${vi}`,
        word: '공원',
        dictionaryForm: '공원',
        romanization: '',
        pos: 'noun',
        posLabelVi: 'Danh từ',
        meaningVi: 'Công viên',
        meaningEn: 'park',
        detailedExplanationVi: 'Nơi đi dạo',
        examples: [],
        topikLevel: 1,
      },
    ],
    grammarList: [
      {
        id: `g-${vi}`,
        name: 'Nhưng',
        pattern: '지만',
        canonicalPattern: '-지만',
        formula: 'V/A + 지만',
        meaningVi: 'Nhưng',
        meaningEn: 'but',
        usageVi: 'Đối lập',
        attachmentRulesVi: 'Gắn trực tiếp vào gốc',
        examples: [],
        topikLevel: 1,
      },
    ],
    analyzedAt: 1000,
  });

  // Partial failure: clause 1 ok, clause 2 failed
  const partial = mergeClauseAnalyses(original, [
    { clause: clauses[0], result: makeClauseResult(clauses[0].original, 'Tuy trời mưa nhiều') },
    { clause: clauses[1], error: 'Timeout' },
  ]);
  assert.equal(partial.isPartial, true);
  assert.equal(partial.failedClauses?.length, 1);
  assert.equal(partial.failedClauses?.[0].id, 'clause-2');
  const partialCheck = validateStructuralResult(partial, original);
  assert.equal(partialCheck.valid, false); // MUST NOT cache partial results

  // Retry succeeds only for clause 2 and merges cleanly with clause 1
  const complete = mergeClauseAnalyses(original, [
    { clause: clauses[0], result: makeClauseResult(clauses[0].original, 'Tuy trời mưa nhiều') },
    { clause: clauses[1], result: makeClauseResult(clauses[1].original, 'chúng tôi đã đi công viên.') },
  ]);
  assert.equal(complete.isPartial, false);
  assert.equal(complete.failedClauses, undefined);
  assert.equal(complete.sentence?.morphemes.length, 4);
  const ids = complete.sentence!.morphemes.map((m) => m.id);
  assert.deepEqual(ids, ['m1', 'm2', 'm3', 'm4']);
  assert.equal(complete.vocabularyList.length, 1); // deduplicated
  assert.equal(complete.grammarList.length, 1); // deduplicated

  const completeCheck = validateStructuralResult(complete, original);
  assert.equal(completeCheck.valid, true);
  assert.equal(completeCheck.uniqueMorphemeIds, true);
  assert.equal(completeCheck.allTreeMorphemeRefsValid, true);
  assert.equal(completeCheck.allOffsetsValid, true);

  const compact = buildCompactStructuralResult(complete);
  assert.ok(compact);
  assert.equal(compact!.clauses.length, 2);
  assert.equal(compact!.morphemes.length, 4);
});

test('Đợt 1 & 3: buildAutoArchiveItemFromDraft sets defaults, mergeDeduplicatedExamples deduplicates, and resolveLinkedSentenceKnowledge pulls latest canonical Archive entry', () => {
  const now = 1_700_000_000_000;
  const srs = createInitialSRS(now, true);

  const mergedExamples = mergeDeduplicatedExamples(
    [{ korean: '학교에 가요.', vietnamese: 'Đi đến trường.' }],
    [
      { korean: '학교에 가요', vietnamese: 'Đi đến trường (trùng)' },
      { korean: '내일 학교에 가요.', vietnamese: 'Ngày mai đi đến trường.' },
    ]
  );
  assert.equal(mergedExamples.length, 2);

  const deepWordSnapshot = {
    id: 'w-deep',
    word: '공부하다',
    dictionaryForm: '공부하다',
    romanization: '',
    pos: 'verb' as const,
    posLabelVi: 'Động từ',
    meaningVi: 'Học tập chuyên sâu',
    meaningEn: 'study',
    detailedExplanationVi: 'Giải thích chuyên sâu đã được cập nhật trong Kho.',
    examples: [{ korean: '매일 한국어를 공부해요.', vietnamese: 'Mỗi ngày học tiếng Hàn.' }],
    topikLevel: 1,
    nuanceVi: 'Thường dùng cho học tập có hệ thống.',
  };

  const wordItem = buildAutoArchiveItemFromDraft(
    {
      category: 'vocabulary',
      title: '공부하다',
      korean: '공부하다',
      dictionaryForm: '공부하다',
      meaningVi: 'Học tập chuyên sâu',
      explanationVi: 'Giải thích chuyên sâu đã được cập nhật trong Kho.',
      topikLevel: 2,
      topic: 'Học tập',
      examples: deepWordSnapshot.examples,
      wordSnapshot: deepWordSnapshot,
    },
    srs,
    { id: 'arch-word-1', timestamp: now }
  );

  assert.equal(wordItem.importance, 1);
  assert.equal(wordItem.notes, '');
  assert.equal(wordItem.folder, 'Học tập');
  assert.ok(wordItem.tags.includes('topik-2'));
  assert.ok(wordItem.tags.includes('hoc-tap'));

  const sentenceDraftResult: AnalysisResult = {
    id: 'sent-1',
    inputRaw: '공부해요.',
    detectedLanguage: 'Korean',
    contentType: 'sentence',
    contentTypeLabelVi: 'Câu hoàn chỉnh',
    confidence: 'high',
    vocabularyList: [
      {
        id: 'w-old',
        word: '공부해요',
        dictionaryForm: '공부하다',
        romanization: '',
        pos: 'verb',
        posLabelVi: 'Động từ',
        meaningVi: 'Học (cơ bản)',
        meaningEn: 'study',
        detailedExplanationVi: '',
        examples: [],
        topikLevel: 1,
      },
    ],
    grammarList: [],
    analyzedAt: now,
  };

  const sentenceItem = buildAutoArchiveItemFromDraft(
    {
      category: 'sentence',
      title: '공부해요.',
      korean: '공부해요.',
      dictionaryForm: '공부해요.',
      meaningVi: 'Tôi học.',
      explanationVi: '',
      topikLevel: 1,
      topic: 'Chung',
      examples: [],
      sentenceSnapshot: sentenceDraftResult,
    },
    srs,
    { id: 'arch-sent-1', timestamp: now, archiveForLinks: [wordItem] }
  );
  assert.equal(sentenceItem.folder, 'Câu mẫu trọng tâm');
  assert.equal(sentenceItem.linkedKnowledgeRefs?.length, 1);
  assert.equal(sentenceItem.linkedKnowledgeRefs?.[0].archiveItemId, 'arch-word-1');

  const resolved = resolveLinkedSentenceKnowledge(sentenceDraftResult, [wordItem]);
  assert.equal(resolved.reusedCount, 1);
  assert.equal(resolved.result.vocabularyList[0].meaningVi, 'Học tập chuyên sâu');
  assert.equal(
    resolved.result.vocabularyList[0].detailedExplanationVi,
    'Giải thích chuyên sâu đã được cập nhật trong Kho.'
  );
  assert.equal(resolved.result.vocabularyList[0].word, '공부해요');
});

test('Giai đoạn 1: IndexedDB v2 -> v3 upgrade deletes ONLY legacy revisions store and preserves all active stores', () => {
  assert.equal(DB_VERSION, 3);
  assert.equal(LEGACY_STORE_REVISIONS, 'revisions');

  const stores = new Set<string>([
    'archive',
    'history',
    'meta',
    'analysis_cache',
    'sync_outbox',
    'tombstones',
    'revisions',
  ]);
  const deleted: string[] = [];
  const created: string[] = [];
  const mockDb: UpgradeableDatabase = {
    objectStoreNames: { contains: (name) => stores.has(name) },
    createObjectStore: (name) => {
      stores.add(name);
      created.push(name);
      return { createIndex: () => undefined };
    },
    deleteObjectStore: (name) => {
      stores.delete(name);
      deleted.push(name);
    },
  };

  const first = applySchemaUpgrade(mockDb);
  assert.equal(first.deletedLegacyRevisions, true);
  assert.deepEqual(deleted, ['revisions']);
  assert.deepEqual(created, []);
  assert.equal(stores.has('revisions'), false);
  for (const keep of ['archive', 'history', 'meta', 'analysis_cache', 'sync_outbox', 'tombstones']) {
    assert.equal(stores.has(keep), true, `Expected store ${keep} to be preserved`);
  }

  // Idempotent second run when 'revisions' no longer exists
  const second = applySchemaUpgrade(mockDb);
  assert.equal(second.deletedLegacyRevisions, false);
  assert.deepEqual(deleted, ['revisions']);
});

test('Giai đoạn 3: jsonGuard parses valid/fenced/trailing-comma JSON and classifies empty/truncated/invalid errors', () => {
  assert.equal(isJsonTruncated('{"a": 1, "b": [1, 2]}'), false);
  assert.equal(isJsonTruncated('{"a": "unclosed'), true);
  assert.equal(isJsonTruncated('{"a": [1, 2}'), false); // malformed nesting, not truncation

  const direct = extractJsonObjectSafe('{"ok": true, "count": 2}');
  assert.equal(direct.repaired, false);
  assert.equal(direct.data.ok, true);

  const fenced = extractJsonObjectSafe('```json\n{"sentence": {"original": "안녕하세요."}}\n```');
  assert.equal(fenced.repaired, false);
  assert.ok(fenced.data.sentence);

  const trailingComma = extractJsonObjectSafe('Lời dẫn\n{"items": ["가", "나",], "ok": true,}\n');
  assert.equal(trailingComma.repaired, true);
  assert.deepEqual(trailingComma.data.items, ['가', '나']);

  assert.throws(
    () => extractJsonObjectSafe('   '),
    (err: unknown) => (err as { code?: string }).code === 'JSON_EMPTY'
  );
  assert.throws(
    () => extractJsonObjectSafe('{"sentence": {"original": "오늘 도서관에서"'),
    (err: unknown) => (err as { code?: string }).code === 'JSON_TRUNCATED'
  );
  assert.throws(
    () => extractJsonObjectSafe('not json at all'),
    (err: unknown) => (err as { code?: string }).code === 'JSON_INVALID'
  );
});

test('Giai đoạn 4: validateBackupPayload rejects bad files, strips prototype keys, ignores legacy revisions, and mergeBackupArchiveItems avoids duplicates', () => {
  assert.equal(validateBackupPayload(null).valid, false);
  assert.equal(validateBackupPayload([]).valid, false);
  assert.equal(validateBackupPayload({ app: 'OTHER', version: 3, archive: [] }).valid, false);
  assert.equal(
    validateBackupPayload({ app: 'HANGUL_AI_PRIVATE', version: 99, archive: [] }).valid,
    false
  );

  const now = 1_700_000_000_000;
  const evilJson = JSON.parse(
    JSON.stringify({
      app: 'HANGUL_AI_PRIVATE',
      version: 2,
      exportedAt: now,
      revisions: [{ id: 'legacy-rev-should-be-ignored' }],
      ['__proto__']: { polluted: true },
      archive: [
        {
          id: 'item-1',
          canonicalKey: 'vocabulary:사과',
          category: 'vocabulary',
          title: '사과',
          korean: '사과',
          dictionaryForm: '사과',
          meaningVi: 'Quả táo',
          explanationVi: 'Trái cây',
          topikLevel: 1,
          topic: 'Ăn uống',
          folder: 'Chung',
          tags: ['topik-1'],
          importance: 1,
          notes: 'ghi chú cũ',
          examples: [{ korean: '사과를 먹어요.', vietnamese: 'Ăn táo.' }],
          srs: createInitialSRS(now, true),
          createdAt: now,
          updatedAt: now,
        },
        {
          id: '',
          korean: 'broken',
          category: 'vocabulary',
        },
      ],
      history: [{ itemId: 'item-1', timestamp: now, rating: 'good', responseTimeMs: 1000, usedHint: false }],
    })
  );

  const checked = validateBackupPayload(evilJson);
  assert.equal(checked.valid, true);
  assert.equal(checked.validArchiveCount, 1);
  assert.equal(checked.validHistoryCount, 1);
  assert.equal(checked.skippedInvalidItems, 1);
  assert.equal(Object.prototype.hasOwnProperty.call(checked.payload!, 'revisions'), false);
  assert.equal(({} as { polluted?: boolean }).polluted, undefined);

  const existing: ArchiveItem[] = [
    {
      ...checked.payload!.archive[0],
      srs: { ...createInitialSRS(now, true), totalReviews: 5, intervalDays: 7 },
      notes: 'ghi chú quan trọng',
      updatedAt: now + 500,
    },
  ];
  const incoming: ArchiveItem[] = [
    // Different ID, same logical key (category + canonicalKey + senseId), newer updatedAt + new example
    {
      ...checked.payload!.archive[0],
      id: 'item-duplicate-id',
      meaningVi: 'Quả táo đỏ',
      notes: '',
      examples: [
        { korean: '사과를 먹어요.', vietnamese: 'Ăn táo.' },
        { korean: '사과가 맛있어요.', vietnamese: 'Táo ngon.' },
      ],
      srs: { ...createInitialSRS(now, true), totalReviews: 1, intervalDays: 1 },
      updatedAt: now + 2000,
    },
    // Brand-new item
    {
      ...checked.payload!.archive[0],
      id: 'item-new',
      canonicalKey: 'vocabulary:물',
      title: '물',
      korean: '물',
      dictionaryForm: '물',
      meaningVi: 'Nước',
      examples: [],
      updatedAt: now + 1000,
    },
  ];

  const mergedRes = mergeBackupArchiveItems(existing, incoming);
  assert.equal(mergedRes.addedCount, 1);
  assert.equal(mergedRes.updatedCount, 1);
  assert.equal(mergedRes.skippedCount, 0);
  assert.equal(mergedRes.merged.length, 2);
  const apple = mergedRes.merged.find((x) => x.korean === '사과')!;
  assert.equal(apple.id, 'item-1'); // keeps existing ID
  assert.equal(apple.meaningVi, 'Quả táo đỏ'); // newer content applied
  assert.equal(apple.notes, 'ghi chú quan trọng'); // non-empty note preserved
  assert.equal(apple.srs.totalReviews, 5); // higher review count SRS preserved
  assert.equal(apple.examples.length, 2); // examples deduplicated & merged
});

test('Giai đoạn 5: Unicode punctuation and long mixed Korean sentences classify and split safely', () => {
  const mixed = '오늘 “한국어” 시험을 준비하느라, 친구들과 카페에서 3시간 동안 이야기하면서 공부했어요! 정말 뿌듯해요. 😊';
  const kind = classifyInputKind(mixed);
  assert.equal(kind, 'paragraph');
  const sentences = splitParagraphSentences(mixed);
  assert.ok(sentences.length >= 2);
  for (const s of sentences) {
    assert.equal(mixed.slice(s.startOffset, s.endOffset), s.original);
  }
});

