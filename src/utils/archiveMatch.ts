import {
  ArchiveAuditAnomaly,
  ArchiveAuditReport,
  ArchiveCategory,
  ArchiveItem,
  ComparisonAnalysis,
  ExampleSentence,
  GrammarAnalysisItem,
  AnalysisResult,
  WordAnalysisItem,
  KnowledgeStatus,
} from '../types/hangul';

export const ANALYSIS_PROMPT_VERSION = 'v2';
export const ANALYSIS_SCHEMA_VERSION = '2';

/**
 * Common Korean particle & grammar allomorph equivalence groups.
 * Maps surface variants (e.g. 을 / 를) to a single canonical pattern (을/를).
 */
const CANONICAL_PARTICLE_MAP: Record<string, string> = {
  을: '을/를',
  를: '을/를',
  '을/를': '을/를',
  '를/을': '을/를',
  은: '은/는',
  는: '은/는',
  '은/는': '은/는',
  '는/은': '은/는',
  이: '이/가',
  가: '이/가',
  '이/가': '이/가',
  '가/이': '이/가',
  과: '과/와',
  와: '과/와',
  '과/와': '과/와',
  '와/과': '과/와',
  이랑: '(이)랑',
  랑: '(이)랑',
  '(이)랑': '(이)랑',
  으로: '(으)로',
  로: '(으)로',
  '(으)로': '(으)로',
  이에요: '이에요/예요',
  예요: '이에요/예요',
  '이에요/예요': '이에요/예요',
  '예요/이에요': '이에요/예요',
  아요: '-아요/어요',
  어요: '-아요/어요',
  해요: '-아요/어요',
  '-아요/어요': '-아요/어요',
  '아요/어요': '-아요/어요',
  았: '-았/었/였-',
  었: '-았/었/였-',
  였: '-았/었/였-',
  '-았/었/였-': '-았/었/였-',
  '았/었/였': '-았/었/였-',
  '았/었': '-았/었/였-',
  고: '-고',
  '-고': '-고',
  아서: '-아/어서',
  어서: '-아/어서',
  해서: '-아/어서',
  '-아/어서': '-아/어서',
  '아/어서': '-아/어서',
  면: '-(으)면',
  으면: '-(으)면',
  '-(으)면': '-(으)면',
  '으)면': '-(으)면',
  지만: '-지만',
  '-지만': '-지만',
  니까: '-(으)니까',
  으니까: '-(으)니까',
  '-(으)니까': '-(으)니까',
};

/**
 * Normalizes a grammar pattern or particle to a clean human-readable canonicalPattern.
 * e.g. "를" -> "을/를", "을" -> "을/를", "V + (으)ㄹ 수 있다" -> "-(으)ㄹ 수 있다".
 */
export function normalizeGrammarPattern(raw?: string | null): string {
  const trimmed = (raw ?? '').normalize('NFC').replace(/#sense-[^#\s]+$/i, '').trim();
  if (!trimmed) return '';
  const stripped = trimmed
    .replace(/^(v|a|adj|n|동사|형용사|명사)\s*\+\s*/gi, '')
    .replace(/[~—–]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/\.$/, '')
    .trim();

  const lower = stripped.toLowerCase();
  if (CANONICAL_PARTICLE_MAP[lower]) {
    return CANONICAL_PARTICLE_MAP[lower];
  }
  const noLeadingDash = lower.replace(/^-+/, '').replace(/-+$/, '');
  if (CANONICAL_PARTICLE_MAP[noLeadingDash]) {
    return CANONICAL_PARTICLE_MAP[noLeadingDash];
  }
  return stripped;
}

/**
 * Normalizes a Korean word, grammar pattern, or sentence into a stable canonical key
 * strictly separated from senseId (strips any legacy `#sense-...` suffix).
 */
export function buildCanonicalKey(category: ArchiveCategory, rawForm?: string | null): string {
  let clean = (rawForm ?? '')
    .normalize('NFC')
    .replace(/#sense-[^#\s]+$/i, '')
    .trim()
    .toLowerCase();

  // Strip accidental category prefix if caller passed an already-canonicalized key
  if (clean.startsWith(`${category}:`)) {
    clean = clean.slice(category.length + 1).trim();
  }

  if (category === 'grammar') {
    const normalized = normalizeGrammarPattern(clean).toLowerCase();
    const compact = normalized.replace(/[\s()+\-/~—–]/g, '');
    return `grammar:${compact}`;
  }

  if (category === 'sentence') {
    const compact = clean
      .replace(/[.!?。！？,，、"'`~]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    return `sentence:${compact}`;
  }

  if (category === 'comparison') {
    const compact = clean
      .replace(/(?:^|\s+)(vs\.?|và|and|과|와)(?=\s+|$)/gi, '|')
      .replace(/\s+/g, '')
      .trim();
    return `comparison:${compact}`;
  }

  // vocabulary & phrase: strip trailing punctuation & normalize spaces
  clean = clean
    .replace(/[.!?。！？,，、"']/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  return `${category}:${clean}`;
}

export function buildAnalysisCacheKey(params: {
  canonicalKey: string;
  category: ArchiveCategory | 'structural';
  senseId?: string;
  promptVersion?: string;
  schemaVersion?: string;
}): string {
  const sense = (params.senseId || 'default').trim();
  const pv = params.promptVersion || ANALYSIS_PROMPT_VERSION;
  const sv = params.schemaVersion || ANALYSIS_SCHEMA_VERSION;
  return `${params.category}::${params.canonicalKey}::${sense}::${pv}::${sv}`;
}

export interface SnapshotBundle {
  wordSnapshot?: WordAnalysisItem;
  grammarSnapshot?: GrammarAnalysisItem;
  sentenceSnapshot?: AnalysisResult;
  comparisonSnapshot?: ComparisonAnalysis;
}

/**
 * Returns ONLY the snapshot field that legally belongs to `category`,
 * clearing any incompatible snapshot fields.
 */
export function sanitizeSnapshotsForCategory(
  category: ArchiveCategory,
  snapshots: SnapshotBundle
): SnapshotBundle {
  switch (category) {
    case 'vocabulary':
    case 'phrase':
      return {
        wordSnapshot: snapshots.wordSnapshot,
        grammarSnapshot: undefined,
        sentenceSnapshot: undefined,
        comparisonSnapshot: undefined,
      };
    case 'grammar':
      return {
        wordSnapshot: undefined,
        grammarSnapshot: snapshots.grammarSnapshot,
        sentenceSnapshot: undefined,
        comparisonSnapshot: undefined,
      };
    case 'sentence':
      return {
        wordSnapshot: undefined,
        grammarSnapshot: undefined,
        sentenceSnapshot: snapshots.sentenceSnapshot,
        comparisonSnapshot: undefined,
      };
    case 'comparison':
      return {
        wordSnapshot: undefined,
        grammarSnapshot: undefined,
        sentenceSnapshot: undefined,
        comparisonSnapshot: snapshots.comparisonSnapshot,
      };
  }
}

export function getActiveSnapshotTypes(item: SnapshotBundle): ('word' | 'grammar' | 'sentence' | 'comparison')[] {
  const types: ('word' | 'grammar' | 'sentence' | 'comparison')[] = [];
  if (item.wordSnapshot) types.push('word');
  if (item.grammarSnapshot) types.push('grammar');
  if (item.sentenceSnapshot) types.push('sentence');
  if (item.comparisonSnapshot) types.push('comparison');
  return types;
}

export function expectedSnapshotTypeForCategory(
  category: ArchiveCategory
): 'word' | 'grammar' | 'sentence' | 'comparison' {
  if (category === 'vocabulary' || category === 'phrase') return 'word';
  if (category === 'grammar') return 'grammar';
  if (category === 'sentence') return 'sentence';
  return 'comparison';
}

export function hasIncompatibleSnapshots(item: Pick<ArchiveItem, 'category'> & SnapshotBundle): boolean {
  const expected = expectedSnapshotTypeForCategory(item.category);
  const active = getActiveSnapshotTypes(item);
  return active.some((t) => t !== expected);
}

/**
 * Checks whether an archive item contains a deep snapshot (not merely basic metadata).
 */
export function isItemDeeplyAnalyzed(item: ArchiveItem): boolean {
  if (item.category === 'vocabulary' || item.category === 'phrase') {
    const w = item.wordSnapshot;
    return Boolean(
      w &&
        ((w.conjugations && w.conjugations.length >= 2) ||
          (w.examples && w.examples.length >= 1) ||
          (w.detailedExplanationVi && w.detailedExplanationVi.length >= 40))
    );
  }
  if (item.category === 'grammar') {
    const g = item.grammarSnapshot;
    return Boolean(
      g &&
        ((g.examples && g.examples.length >= 1) ||
          (g.attachmentRulesVi && g.attachmentRulesVi.length >= 25))
    );
  }
  if (item.category === 'sentence') {
    return Boolean(item.sentenceSnapshot?.sentence?.parseTree);
  }
  if (item.category === 'comparison') {
    return Boolean(item.comparisonSnapshot?.items?.length);
  }
  return false;
}

/**
 * Produces a lightweight audit report over an array of archive records
 * checking snapshots, category alignment, canonicalKey normalization, and duplicates.
 */
export function auditArchiveIntegrity(archive: ArchiveItem[]): ArchiveAuditReport {
  let withWordSnapshot = 0;
  let withGrammarSnapshot = 0;
  let withSentenceSnapshot = 0;
  let withComparisonSnapshot = 0;

  const incompatibleMultipleSnapshots: ArchiveAuditAnomaly[] = [];
  const categoryMismatch: ArchiveAuditAnomaly[] = [];
  const invalidCanonicalKey: ArchiveAuditAnomaly[] = [];
  const missingSnapshot: ArchiveAuditAnomaly[] = [];
  const keyGroups = new Map<string, ArchiveItem[]>();

  for (const item of archive) {
    const active = getActiveSnapshotTypes(item);
    if (item.wordSnapshot) withWordSnapshot += 1;
    if (item.grammarSnapshot) withGrammarSnapshot += 1;
    if (item.sentenceSnapshot) withSentenceSnapshot += 1;
    if (item.comparisonSnapshot) withComparisonSnapshot += 1;

    const expected = expectedSnapshotTypeForCategory(item.category);

    if (active.length > 1) {
      incompatibleMultipleSnapshots.push({
        itemId: item.id,
        korean: item.korean,
        category: item.category,
        issue: `Chứa nhiều snapshot cùng lúc (${active.join(', ')})`,
      });
    }

    if (active.some((t) => t !== expected)) {
      categoryMismatch.push({
        itemId: item.id,
        korean: item.korean,
        category: item.category,
        issue: `Loại ${item.category} nhưng chứa snapshot sai loại (${active.filter((t) => t !== expected).join(', ')})`,
      });
    }

    if (!active.includes(expected)) {
      missingSnapshot.push({
        itemId: item.id,
        korean: item.korean,
        category: item.category,
        issue: `Thiếu snapshot chính (${expected}Snapshot)`,
      });
    }

    const expectedKey = buildCanonicalKey(item.category, item.dictionaryForm || item.korean);
    if (!item.canonicalKey || item.canonicalKey.includes('#sense-') || item.canonicalKey !== expectedKey) {
      invalidCanonicalKey.push({
        itemId: item.id,
        korean: item.korean,
        category: item.category,
        issue: `canonicalKey "${item.canonicalKey || '(rỗng)'}" chưa chuẩn (chuẩn: "${expectedKey}")`,
      });
    }

    const senseKey = `${item.category}::${expectedKey}::${item.senseId || 'default'}`;
    const list = keyGroups.get(senseKey) ?? [];
    list.push(item);
    keyGroups.set(senseKey, list);
  }

  const duplicates: ArchiveAuditReport['duplicates'] = [];
  for (const [key, list] of keyGroups.entries()) {
    if (list.length > 1) {
      duplicates.push({
        key,
        itemIds: list.map((x) => x.id),
        korean: list[0].korean,
      });
    }
  }

  return {
    total: archive.length,
    withWordSnapshot,
    withGrammarSnapshot,
    withSentenceSnapshot,
    withComparisonSnapshot,
    incompatibleMultipleSnapshots,
    categoryMismatch,
    invalidCanonicalKey,
    duplicates,
    missingSnapshot,
  };
}

/**
 * Normalizes a legacy record safely without destroying SRS, folder, tags, or notes.
 */
export function normalizeArchiveItem(item: ArchiveItem): ArchiveItem {
  const cleanSnapshots = sanitizeSnapshotsForCategory(item.category, item);
  const legacySenseMatch = item.canonicalKey?.match(/#sense-([^#\s]+)$/i);
  const senseId = item.senseId || (legacySenseMatch ? `sense-${legacySenseMatch[1]}` : undefined);
  const canonicalKey = buildCanonicalKey(item.category, item.dictionaryForm || item.korean);
  const { currentVersion: _cv, lastRevisionId: _lr, ...rest } = item as ArchiveItem & {
    currentVersion?: unknown;
    lastRevisionId?: unknown;
  };
  return {
    ...rest,
    canonicalKey,
    senseId,
    ...cleanSnapshots,
  };
}

export type DuplicateStatus =
  | { state: 'none' }
  | { state: 'exact'; existing: ArchiveItem; hasNewExample: boolean }
  | { state: 'homonym_possible'; existing: ArchiveItem[] };

/**
 * Strictly checks duplicate knowledge using:
 *   category + canonicalKey + senseId
 * Never blindly overwrites a different sense of the same word.
 */
export function findArchiveDuplicate(
  archive: ArchiveItem[],
  candidate: {
    category: ArchiveCategory;
    dictionaryForm: string;
    korean: string;
    meaningVi: string;
    senseId?: string;
    examples?: ExampleSentence[];
  }
): DuplicateStatus {
  const key = buildCanonicalKey(candidate.category, candidate.dictionaryForm || candidate.korean);
  const surfaceKey = buildCanonicalKey(candidate.category, candidate.korean);

  const sameCategoryAndKey = archive.filter((item) => {
    if (item.category !== candidate.category) return false;
    const itemKey = buildCanonicalKey(item.category, item.dictionaryForm || item.korean);
    const storedKey = item.canonicalKey?.replace(/#sense-[^#\s]+$/i, '');
    return (
      storedKey === key ||
      storedKey === surfaceKey ||
      itemKey === key ||
      itemKey === surfaceKey
    );
  });

  if (sameCategoryAndKey.length === 0) {
    return { state: 'none' };
  }

  // If caller specifies a concrete senseId, match ONLY that sense strictly.
  if (candidate.senseId) {
    const exactSense = sameCategoryAndKey.find((item) => item.senseId === candidate.senseId);
    if (exactSense) {
      return evaluateMatchMeaning(exactSense, candidate, [exactSense]);
    }
    return { state: 'none' };
  }

  // Check if any existing sense overlaps in meaning
  for (const existing of sameCategoryAndKey) {
    const evalRes = evaluateMatchMeaning(existing, candidate, sameCategoryAndKey);
    if (evalRes.state === 'exact') {
      return evalRes;
    }
  }

  // Otherwise same canonicalKey exists, but with genuinely distinct meaning(s)
  return {
    state: 'homonym_possible',
    existing: sameCategoryAndKey,
  };
}

function normalizeMeaningToken(text?: string | null): string {
  return (text ?? '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const VI_STOP_WORDS = new Set(['la', 'va', 'cua', 'cho', 'voi', 'trong', 'khi', 'mot', 'cac', 'nhu', 'the', 'nay', 'kia']);

function evaluateMatchMeaning(
  primary: ArchiveItem,
  candidate: { meaningVi: string; examples?: ExampleSentence[] },
  allMatches?: ArchiveItem[]
): DuplicateStatus {
  const existingMeaning = normalizeMeaningToken(primary.meaningVi);
  const candidateMeaning = normalizeMeaningToken(candidate.meaningVi);

  if (existingMeaning && candidateMeaning) {
    const existingWords = new Set(
      existingMeaning.split(' ').filter((w) => w.length >= 2 && !VI_STOP_WORDS.has(w))
    );
    const candWords = candidateMeaning
      .split(' ')
      .filter((w) => w.length >= 2 && !VI_STOP_WORDS.has(w));
    const hasOverlap =
      existingMeaning === candidateMeaning ||
      existingMeaning.includes(candidateMeaning) ||
      candidateMeaning.includes(existingMeaning) ||
      candWords.some((w) => existingWords.has(w));

    if (!hasOverlap && existingWords.size > 0 && candWords.length > 0) {
      return {
        state: 'homonym_possible',
        existing: allMatches && allMatches.length > 0 ? allMatches : [primary],
      };
    }
  }

  const existingKoreanExamples = new Set(
    primary.examples.map((ex) => ex.korean.replace(/\s+/g, '').replace(/[.!?]/g, ''))
  );
  const hasNewExample = Boolean(
    candidate.examples?.some((ex) => {
      const norm = ex.korean.replace(/\s+/g, '').replace(/[.!?]/g, '');
      return norm.length > 0 && !existingKoreanExamples.has(norm);
    })
  );

  return {
    state: 'exact',
    existing: primary,
    hasNewExample,
  };
}

/**
 * Resolves a detected sentence component against the local Archive (Tier 1 -> Archive reuse)
 * without calling AI.
 */
export function lookupArchiveKnowledge(
  archive: ArchiveItem[],
  params: {
    category: ArchiveCategory;
    form: string;
    meaningVi?: string;
    senseId?: string;
  }
): { status: KnowledgeStatus; item?: ArchiveItem } {
  const dup = findArchiveDuplicate(archive, {
    category: params.category,
    dictionaryForm: params.form,
    korean: params.form,
    meaningVi: params.meaningVi || '',
    senseId: params.senseId,
  });

  if (dup.state === 'exact') {
    const deep = isItemDeeplyAnalyzed(dup.existing);
    return {
      status: deep ? 'saved_deep' : 'saved_basic',
      item: dup.existing,
    };
  }
  return { status: 'new' };
}

/**
 * Checks partial coverage of a sentence's detected words and grammar items in the archive.
 */
export function computePartialCoverage(
  archive: ArchiveItem[],
  words: { dictionaryForm: string; meaningVi: string }[],
  grammarItems: { pattern: string; meaningVi: string }[]
) {
  let savedWords = 0;
  let savedGrammar = 0;

  const wordStatuses = words.map((w) => {
    const status = findArchiveDuplicate(archive, {
      category: 'vocabulary',
      dictionaryForm: w.dictionaryForm,
      korean: w.dictionaryForm,
      meaningVi: w.meaningVi,
    });
    const isSaved = status.state === 'exact';
    if (isSaved) savedWords += 1;
    return { dictionaryForm: w.dictionaryForm, status };
  });

  const grammarStatuses = grammarItems.map((g) => {
    const status = findArchiveDuplicate(archive, {
      category: 'grammar',
      dictionaryForm: g.pattern,
      korean: g.pattern,
      meaningVi: g.meaningVi,
    });
    const isSaved = status.state === 'exact';
    if (isSaved) savedGrammar += 1;
    return { pattern: g.pattern, status };
  });

  return {
    totalDetected: words.length + grammarItems.length,
    totalSaved: savedWords + savedGrammar,
    savedWords,
    savedGrammar,
    wordStatuses,
    grammarStatuses,
  };
}

/**
 * Merges two example lists while deduplicating by normalized Korean sentence text.
 */
export function mergeDeduplicatedExamples(
  existing: ExampleSentence[],
  incoming: ExampleSentence[]
): ExampleSentence[] {
  const seen = new Set(
    existing.map((ex) => ex.korean.replace(/\s+/g, '').replace(/[.!?。！？]/g, ''))
  );
  const merged = [...existing];
  for (const ex of incoming) {
    const norm = ex.korean.replace(/\s+/g, '').replace(/[.!?。！？]/g, '');
    if (norm && !seen.has(norm)) {
      merged.push(ex);
      seen.add(norm);
    }
  }
  return merged;
}

/**
 * Auto-classifies folder name from category + topic so new saves need zero manual form entry.
 */
export function autoClassifyFolder(category: ArchiveCategory, topic?: string): string {
  if (category === 'grammar') return 'Ngữ pháp';
  if (category === 'sentence') return 'Câu mẫu trọng tâm';
  if (category === 'comparison') return 'So sánh ngữ pháp';
  if (category === 'phrase') return 'Cụm từ & Thành ngữ';
  const cleanTopic = (topic ?? '').trim();
  if (cleanTopic && cleanTopic.toLowerCase() !== 'chung' && cleanTopic.toLowerCase() !== 'từ vựng') {
    return cleanTopic;
  }
  return 'Từ vựng TOPIK';
}

/**
 * Builds auto tags from TOPIK level and topic.
 */
export function buildAutoTags(topikLevel: number, topic?: string): string[] {
  const tags = [`topik-${Math.min(6, Math.max(1, Math.round(topikLevel || 1)))}`];
  const cleanTopic = (topic ?? '').trim().toLowerCase();
  if (cleanTopic && cleanTopic !== 'chung' && cleanTopic !== 'từ vựng' && cleanTopic !== 'ngữ pháp') {
    const slug = cleanTopic
      .replace(/đ/g, 'd')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 32);
    if (slug && !tags.includes(slug)) {
      tags.push(slug);
    }
  }
  return tags;
}

/**
 * Builds a complete ArchiveItem from a SaveModalDraft with zero manual user input:
 * - auto folder
 * - auto tags (TOPIK + topic)
 * - default importance = 1 (Bình thường)
 * - empty notes
 * - sanitized snapshot strictly matching category
 */
export function buildAutoArchiveItemFromDraft(
  draft: {
    category: ArchiveCategory;
    title: string;
    korean: string;
    dictionaryForm: string;
    meaningVi: string;
    meaningEn?: string;
    romanization?: string;
    pronunciation?: string;
    explanationVi: string;
    topikLevel: number;
    topic: string;
    examples: ExampleSentence[];
    wordSnapshot?: WordAnalysisItem;
    grammarSnapshot?: GrammarAnalysisItem;
    sentenceSnapshot?: AnalysisResult;
    comparisonSnapshot?: ComparisonAnalysis;
    senseId?: string;
  },
  srs: ArchiveItem['srs'],
  options?: { id?: string; timestamp?: number; senseId?: string; archiveForLinks?: ArchiveItem[] }
): ArchiveItem {
  const now = options?.timestamp ?? Date.now();
  const baseCanonical = buildCanonicalKey(draft.category, draft.dictionaryForm || draft.korean);
  const cleanSnapshots = sanitizeSnapshotsForCategory(draft.category, {
    wordSnapshot: draft.wordSnapshot,
    grammarSnapshot: draft.grammarSnapshot,
    sentenceSnapshot: draft.sentenceSnapshot,
    comparisonSnapshot: draft.comparisonSnapshot,
  });

  // Build linkedKnowledgeRefs for sentence items so saved sentences reference canonical Archive items
  let linkedKnowledgeRefs: ArchiveItem['linkedKnowledgeRefs'] | undefined;
  if (draft.category === 'sentence' && draft.sentenceSnapshot && options?.archiveForLinks) {
    const refs: NonNullable<ArchiveItem['linkedKnowledgeRefs']> = [];
    const seen = new Set<string>();
    for (const w of draft.sentenceSnapshot.vocabularyList || []) {
      const k = buildCanonicalKey('vocabulary', w.dictionaryForm || w.word);
      if (seen.has(k)) continue;
      seen.add(k);
      const match = lookupArchiveKnowledge(options.archiveForLinks, {
        category: 'vocabulary',
        form: w.dictionaryForm || w.word,
        meaningVi: w.meaningVi,
      });
      refs.push({
        canonicalKey: k,
        category: 'vocabulary',
        senseId: match.item?.senseId,
        archiveItemId: match.item?.id,
      });
    }
    for (const g of draft.sentenceSnapshot.grammarList || []) {
      const k = buildCanonicalKey('grammar', g.canonicalPattern || g.pattern);
      if (seen.has(k)) continue;
      seen.add(k);
      const match = lookupArchiveKnowledge(options.archiveForLinks, {
        category: 'grammar',
        form: g.canonicalPattern || g.pattern,
        meaningVi: g.meaningVi,
      });
      refs.push({
        canonicalKey: k,
        category: 'grammar',
        senseId: match.item?.senseId,
        archiveItemId: match.item?.id,
      });
    }
    if (refs.length > 0) {
      linkedKnowledgeRefs = refs.slice(0, 100);
    }
  }

  return {
    id: options?.id ?? `arch-${now}-${Math.random().toString(36).slice(2, 7)}`,
    canonicalKey: baseCanonical,
    senseId: options?.senseId ?? draft.senseId,
    category: draft.category,
    title: (draft.title || draft.dictionaryForm || draft.korean).trim(),
    korean: draft.korean,
    dictionaryForm: draft.dictionaryForm || draft.korean,
    meaningVi: (draft.meaningVi || '—').trim(),
    meaningEn: draft.meaningEn,
    romanization: draft.romanization,
    pronunciation: draft.pronunciation,
    explanationVi: draft.explanationVi || '',
    topikLevel: Math.min(6, Math.max(1, Math.round(draft.topikLevel || 1))),
    topic: draft.topic || 'Chung',
    folder: autoClassifyFolder(draft.category, draft.topic),
    tags: buildAutoTags(draft.topikLevel || 1, draft.topic),
    importance: 1, // Default: Bình thường
    notes: '',
    examples: Array.isArray(draft.examples) ? draft.examples : [],
    ...cleanSnapshots,
    ...(linkedKnowledgeRefs ? { linkedKnowledgeRefs } : {}),
    srs,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Resolves vocabulary & grammar entries inside a sentence AnalysisResult dynamically
 * against the live Archive so saved sentences always reflect updated canonical knowledge
 * without mutating the original sentence structure.
 */
export function resolveLinkedSentenceKnowledge(
  result: AnalysisResult,
  archive: ArchiveItem[]
): { result: AnalysisResult; reusedCount: number } {
  let reusedCount = 0;

  const vocabularyList = (result.vocabularyList || []).map((w) => {
    const lookup = lookupArchiveKnowledge(archive, {
      category: 'vocabulary',
      form: w.dictionaryForm || w.word,
      meaningVi: w.meaningInContextVi || w.meaningVi,
    });
    if (!lookup.item) return w;
    if (lookup.status === 'saved_deep' && lookup.item.wordSnapshot) {
      reusedCount += 1;
      return {
        ...lookup.item.wordSnapshot,
        id: w.id,
        word: w.word || lookup.item.wordSnapshot.word,
        meaningInContextVi: w.meaningInContextVi || lookup.item.wordSnapshot.meaningInContextVi,
      };
    }
    reusedCount += 1;
    return {
      ...w,
      meaningVi: w.meaningVi || lookup.item.meaningVi,
      detailedExplanationVi: w.detailedExplanationVi || lookup.item.explanationVi,
      examples: w.examples?.length ? w.examples : lookup.item.examples,
    };
  });

  const grammarList = (result.grammarList || []).map((g) => {
    const lookup = lookupArchiveKnowledge(archive, {
      category: 'grammar',
      form: g.canonicalPattern || g.pattern,
      meaningVi: g.meaningVi,
    });
    if (!lookup.item) return g;
    if (lookup.status === 'saved_deep' && lookup.item.grammarSnapshot) {
      reusedCount += 1;
      return {
        ...lookup.item.grammarSnapshot,
        id: g.id,
      };
    }
    reusedCount += 1;
    return {
      ...g,
      meaningVi: g.meaningVi || lookup.item.meaningVi,
      usageVi: g.usageVi || lookup.item.explanationVi,
      examples: g.examples?.length ? g.examples : lookup.item.examples,
    };
  });

  return {
    result: {
      ...result,
      vocabularyList,
      grammarList,
      reusedFromArchive: reusedCount > 0 || result.reusedFromArchive,
    },
    reusedCount,
  };
}
