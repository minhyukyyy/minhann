import {
  AnalysisResult,
  Morpheme,
  StructuralClause,
  StructuralResult,
  SyntaxNode,
} from '../types/hangul';
import { buildCanonicalKey, normalizeGrammarPattern } from './archiveMatch';

export type InputKind = 'word_or_phrase' | 'single_sentence' | 'long_complex_sentence' | 'paragraph';

export const SINGLE_TURN_CLAUSE_LIMIT = 420;
export const SAFE_TOTAL_TEXT_LIMIT = 24000;

export interface ParagraphSentenceSpan {
  id: string;
  index: number;
  startOffset: number;
  endOffset: number;
  original: string;
}

export interface ClausePartInput {
  clause: StructuralClause;
  result?: AnalysisResult;
  error?: string;
}

export interface StructuralValidationReport {
  valid: boolean;
  errors: string[];
  uniqueMorphemeIds: boolean;
  allTreeMorphemeRefsValid: boolean;
  allOffsetsValid: boolean;
}

/**
 * Classifies input text into word/phrase, single sentence, long complex sentence, or paragraph.
 */
export function classifyInputKind(rawText: string): InputKind {
  const text = rawText.trim();
  if (!text) return 'word_or_phrase';

  const sentences = splitParagraphSentences(text);
  if (sentences.length > 1) return 'paragraph';

  if (text.length > SINGLE_TURN_CLAUSE_LIMIT) return 'long_complex_sentence';

  const hasTerminalPunct = /[.!?。！？]$/.test(text);
  const spaceCount = (text.match(/\s+/g) || []).length;
  if (!hasTerminalPunct && spaceCount <= 2 && text.length <= 28) {
    return 'word_or_phrase';
  }

  return 'single_sentence';
}

/**
 * Splits a paragraph into sentence spans preserving exact start/end offsets in the original text.
 * Never drops text or silently truncates.
 */
export function splitParagraphSentences(rawText: string): ParagraphSentenceSpan[] {
  const text = rawText;
  if (!text.trim()) return [];

  const spans: ParagraphSentenceSpan[] = [];
  // Match sentence segments ending in ., !, ?, 。, ！, ？ or newline, or trailing remainder
  const re = /[^\n.!?。！？]+(?:[.!?。！？]+|\n+|$)/g;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = re.exec(text)) !== null) {
    const rawSegment = match[0];
    const leadWs = rawSegment.length - rawSegment.trimStart().length;
    const trailWs = rawSegment.length - rawSegment.trimEnd().length;
    const startOffset = match.index + leadWs;
    const endOffset = match.index + rawSegment.length - trailWs;
    const original = text.slice(startOffset, endOffset);
    if (original.trim().length > 0) {
      spans.push({
        id: `sent-${idx + 1}`,
        index: idx,
        startOffset,
        endOffset,
        original,
      });
      idx += 1;
    }
  }

  return spans;
}

/**
 * Grammatical connective boundary regexes for Korean clauses.
 * Splits AFTER connective endings / commas, never in the middle of a grammar unit.
 */
const CLAUSE_ENDING_RE =
  /(?:기\s*때문에|을\s*때|ㄹ\s*때|지만|는데|은데|ㄴ데|아서|어서|해서|으니까|니까|으면서|면서|으므로|므로|더니|더라도|거나|든지|도록|려고|으려고|고도|고서|고),?\s+$/;
const COMMA_BREAK_RE = /[,;，；]\s+$/;

/**
 * Splits a single long Korean sentence into clause chunks ONLY when needed
 * (length > maxClauseChars). Preserves full-sentence offsets and avoids cutting mid-phrase.
 */
export function splitSentenceIntoClauses(
  sentenceText: string,
  maxClauseChars = SINGLE_TURN_CLAUSE_LIMIT,
  baseOffset = 0
): StructuralClause[] {
  const trimmedLen = sentenceText.trim().length;
  if (trimmedLen === 0) return [];

  const lead = sentenceText.length - sentenceText.trimStart().length;
  const trimmed = sentenceText.trim();
  const absStart = baseOffset + lead;

  if (trimmed.length <= maxClauseChars) {
    return [
      {
        id: 'clause-1',
        startOffset: absStart,
        endOffset: absStart + trimmed.length,
        original: trimmed,
      },
    ];
  }

  const clauses: StructuralClause[] = [];
  let cursor = 0;
  let clauseNum = 1;

  while (cursor < trimmed.length) {
    const remaining = trimmed.length - cursor;
    if (remaining <= maxClauseChars) {
      const piece = trimmed.slice(cursor);
      const pLead = piece.length - piece.trimStart().length;
      const pTrail = piece.length - piece.trimEnd().length;
      const sOff = absStart + cursor + pLead;
      const eOff = absStart + cursor + piece.length - pTrail;
      if (eOff > sOff) {
        clauses.push({
          id: `clause-${clauseNum++}`,
          startOffset: sOff,
          endOffset: eOff,
          original: trimmed.slice(cursor + pLead, cursor + piece.length - pTrail),
        });
      }
      break;
    }

    const windowStart = cursor + Math.floor(maxClauseChars * 0.45);
    const windowEnd = Math.min(trimmed.length, cursor + maxClauseChars);
    const candidateSlice = trimmed.slice(cursor, windowEnd);

    // 1. Prefer Korean connective ending boundary inside the safe tail window
    let splitIdx = -1;
    for (let pos = candidateSlice.length; pos >= windowStart - cursor; pos--) {
      const sub = candidateSlice.slice(0, pos);
      if (CLAUSE_ENDING_RE.test(sub)) {
        splitIdx = cursor + pos;
        break;
      }
    }

    // 2. Fallback to comma/semicolon boundary
    if (splitIdx === -1) {
      for (let pos = candidateSlice.length; pos >= windowStart - cursor; pos--) {
        const sub = candidateSlice.slice(0, pos);
        if (COMMA_BREAK_RE.test(sub)) {
          splitIdx = cursor + pos;
          break;
        }
      }
    }

    // 3. Last resort: whitespace boundary (never cut inside an eojeol/word)
    if (splitIdx === -1) {
      const ws = candidateSlice.lastIndexOf(' ');
      if (ws > windowStart - cursor - 80 && ws > 0) {
        splitIdx = cursor + ws + 1;
      } else {
        // If there is literally no space, advance to the next space so we don't slice mid-word
        const nextWs = trimmed.indexOf(' ', windowEnd);
        splitIdx = nextWs === -1 ? trimmed.length : nextWs + 1;
      }
    }

    const piece = trimmed.slice(cursor, splitIdx);
    const pLead = piece.length - piece.trimStart().length;
    const pTrail = piece.length - piece.trimEnd().length;
    const sOff = absStart + cursor + pLead;
    const eOff = absStart + cursor + piece.length - pTrail;

    if (eOff > sOff) {
      clauses.push({
        id: `clause-${clauseNum++}`,
        startOffset: sOff,
        endOffset: eOff,
        original: trimmed.slice(cursor + pLead, cursor + piece.length - pTrail),
      });
    }
    cursor = splitIdx;
  }

  return clauses;
}

function remapSyntaxTreeIds(
  node: SyntaxNode,
  morphemeIdMap: Map<string, string>,
  prefix: string,
  validIds: Set<string>
): SyntaxNode {
  const mappedMorphIds = (node.morphemeIds || [])
    .map((oldId) => morphemeIdMap.get(oldId) ?? '')
    .filter((id) => id.length > 0 && validIds.has(id));

  const children = node.children?.map((ch, idx) =>
    remapSyntaxTreeIds(ch, morphemeIdMap, `${prefix}-${idx + 1}`, validIds)
  );

  // Aggregate child morphemeIds if a parent node omitted them
  const combinedIds =
    mappedMorphIds.length > 0
      ? mappedMorphIds
      : children
        ? Array.from(new Set(children.flatMap((c) => c.morphemeIds)))
        : [];

  return {
    ...node,
    id: `${prefix}-${node.id}`,
    morphemeIds: combinedIds,
    ...(children && children.length > 0 ? { children } : { children: undefined }),
  };
}

/**
 * Merges clause-level structural analyses into ONE unified sentence AnalysisResult:
 * - Single contiguous morphemes array with unique IDs (`m1..mN`) & `occurrenceId`
 * - Single unified ParseTree (`node-root` -> clause subtrees)
 * - Deduplicated vocabularyList & grammarList
 * - Preserves failedClauses so caller can retry ONLY failed clauses without discarding successes
 */
export function mergeClauseAnalyses(
  originalSentence: string,
  parts: ClausePartInput[]
): AnalysisResult {
  const mergedMorphemes: Morpheme[] = [];
  const clauseChildren: SyntaxNode[] = [];
  const vocabMap = new Map<string, AnalysisResult['vocabularyList'][number]>();
  const grammarMap = new Map<string, AnalysisResult['grammarList'][number]>();
  const translations: string[] = [];
  const literals: string[] = [];
  const failedClauses: NonNullable<AnalysisResult['failedClauses']> = [];
  const clausesMeta: NonNullable<AnalysisResult['clauses']> = [];

  let nextMorphemeNum = 1;
  let nextSurfaceIdx = 0;
  let maxTopik = 1;
  let politeness = '';

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const clause = part.clause;
    if (!part.result?.sentence || part.error) {
      failedClauses.push({
        id: clause.id,
        startOffset: clause.startOffset,
        endOffset: clause.endOffset,
        original: clause.original,
        error: part.error || 'Mệnh đề chưa có dữ liệu phân tích hợp lệ.',
      });
      clausesMeta.push({
        ...clause,
        status: 'failed',
        error: part.error || 'Phân tích thất bại',
      });
      continue;
    }

    clausesMeta.push({ ...clause, status: 'ok' });
    const s = part.result.sentence;
    if (s.naturalTranslationVi) translations.push(s.naturalTranslationVi.trim());
    if (s.literalTranslationVi) literals.push(s.literalTranslationVi.trim());
    if (s.topikLevel > maxTopik) maxTopik = s.topikLevel;
    if (s.politenessLevelVi) politeness = s.politenessLevelVi;

    const idMap = new Map<string, string>();
    const validIds = new Set<string>();
    let maxLocalSurface = -1;

    for (const m of s.morphemes || []) {
      const newId = `m${nextMorphemeNum++}`;
      idMap.set(m.id, newId);
      validIds.add(newId);
      const localSurface = typeof m.surfaceIndex === 'number' ? m.surfaceIndex : 0;
      if (localSurface > maxLocalSurface) maxLocalSurface = localSurface;

      mergedMorphemes.push({
        ...m,
        id: newId,
        occurrenceId: `occ-${newId.slice(1)}`,
        surfaceIndex: nextSurfaceIdx + localSurface,
      });
    }
    nextSurfaceIdx += maxLocalSurface + 1;

    const remappedTree = remapSyntaxTreeIds(s.parseTree, idMap, `cl${i + 1}`, validIds);
    const clauseMorphemeIds = Array.from(validIds);
    clauseChildren.push({
      id: `node-clause-${i + 1}`,
      labelVi: parts.length > 1 ? `Mệnh đề ${i + 1}` : remappedTree.labelVi,
      labelEn: parts.length > 1 ? `Clause ${i + 1}` : remappedTree.labelEn,
      role: i === parts.length - 1 ? 'predicate' : 'subordinate',
      koreanText: clause.original,
      meaningVi: s.naturalTranslationVi || '',
      functionVi:
        parts.length > 1
          ? `Mệnh đề thành phần ${i + 1}/${parts.length} của câu gốc`
          : remappedTree.functionVi,
      morphemeIds: clauseMorphemeIds,
      children: remappedTree.children && remappedTree.children.length > 0 ? remappedTree.children : undefined,
    });

    for (const w of part.result.vocabularyList || []) {
      const key = buildCanonicalKey('vocabulary', w.dictionaryForm || w.word);
      if (!vocabMap.has(key)) vocabMap.set(key, w);
    }
    for (const g of part.result.grammarList || []) {
      const normPattern = normalizeGrammarPattern(g.canonicalPattern || g.pattern);
      const key = buildCanonicalKey('grammar', normPattern);
      if (!grammarMap.has(key)) {
        grammarMap.set(key, { ...g, canonicalPattern: normPattern });
      }
    }
  }

  const allRootMorphIds = mergedMorphemes.map((m) => m.id);
  const unifiedParseTree: SyntaxNode =
    parts.length === 1 && clauseChildren.length === 1
      ? {
          ...clauseChildren[0],
          id: 'node-root',
          labelVi: 'Câu hoàn chỉnh',
          labelEn: 'Sentence (S)',
          role: 'root',
          koreanText: originalSentence,
        }
      : {
          id: 'node-root',
          labelVi: 'Câu phức hoàn chỉnh',
          labelEn: 'Complex Sentence (S)',
          role: 'root',
          koreanText: originalSentence,
          meaningVi: translations.join(' '),
          functionVi: `Hợp nhất ${clauseChildren.length}/${parts.length} mệnh đề theo đúng thứ tự câu gốc`,
          morphemeIds: allRootMorphIds,
          children: clauseChildren,
        };

  return {
    id: `an-merged-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    inputRaw: originalSentence,
    detectedLanguage: 'Korean',
    contentType: 'sentence',
    contentTypeLabelVi:
      parts.length > 1 ? `Câu phức dài (${parts.length} mệnh đề)` : 'Câu hoàn chỉnh (Sentence)',
    confidence: failedClauses.length === 0 ? 'high' : 'medium',
    sentence: {
      original: originalSentence,
      naturalTranslationVi: translations.join(' '),
      literalTranslationVi: literals.join(' '),
      romanization: '',
      actualPronunciation: '',
      topikLevel: maxTopik,
      politenessLevelVi: politeness || undefined,
      morphemes: mergedMorphemes,
      parseTree: unifiedParseTree,
    },
    clauses: clausesMeta,
    vocabularyList: Array.from(vocabMap.values()),
    grammarList: Array.from(grammarMap.values()),
    tier: 'structural',
    deepAnalyzed: false,
    isPartial: failedClauses.length > 0,
    failedClauses: failedClauses.length > 0 ? failedClauses : undefined,
    analyzedAt: Date.now(),
  };
}

/**
 * Validates structural integrity before rendering or saving to cache.
 * Partial or broken results are NEVER allowed into cache.
 */
export function validateStructuralResult(
  result: AnalysisResult,
  originalText: string
): StructuralValidationReport {
  const errors: string[] = [];
  let uniqueMorphemeIds = true;
  let allTreeMorphemeRefsValid = true;
  let allOffsetsValid = true;

  if (result.isPartial || (result.failedClauses && result.failedClauses.length > 0)) {
    errors.push(`Còn ${result.failedClauses?.length ?? 1} mệnh đề chưa phân tích thành công.`);
  }

  if (result.clauses) {
    for (const cl of result.clauses) {
      if (cl.startOffset < 0 || cl.endOffset > originalText.length || cl.endOffset < cl.startOffset) {
        allOffsetsValid = false;
        errors.push(`Offset mệnh đề ${cl.id} nằm ngoài phạm vi văn bản gốc.`);
      }
    }
  }

  if (result.sentence) {
    const idSet = new Set<string>();
    for (const m of result.sentence.morphemes || []) {
      if (!m.id || idSet.has(m.id)) {
        uniqueMorphemeIds = false;
        errors.push(`ID hình vị bị trùng hoặc rỗng: "${m.id}".`);
      }
      idSet.add(m.id);
    }

    const walk = (node: SyntaxNode) => {
      for (const refId of node.morphemeIds || []) {
        if (!idSet.has(refId)) {
          allTreeMorphemeRefsValid = false;
          errors.push(`Nút "${node.labelVi}" tham chiếu morphemeId không tồn tại: "${refId}".`);
        }
      }
      for (const ch of node.children || []) walk(ch);
    };
    if (result.sentence.parseTree) {
      walk(result.sentence.parseTree);
    } else {
      errors.push('Thiếu cây cú pháp parseTree.');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    uniqueMorphemeIds,
    allTreeMorphemeRefsValid,
    allOffsetsValid,
  };
}

/**
 * Projects a full AnalysisResult into the compact StructuralResult schema
 * referencing canonical vocabulary/grammar keys without duplicating explanations.
 */
export function buildCompactStructuralResult(result: AnalysisResult): StructuralResult | null {
  if (!result.sentence) return null;
  const morphemes = result.sentence.morphemes || [];
  const vocabBuckets = new Map<string, string[]>();
  const grammarBuckets = new Map<string, string[]>();

  for (const m of morphemes) {
    const occId = m.occurrenceId || m.id;
    if (m.pos === 'particle' || m.pos === 'ending') {
      const pattern = normalizeGrammarPattern(m.canonicalKey || m.baseForm || m.text);
      if (pattern) {
        const list = grammarBuckets.get(pattern) ?? [];
        list.push(occId);
        grammarBuckets.set(pattern, list);
      }
    } else if (m.pos === 'noun' || m.pos === 'verb' || m.pos === 'adjective' || m.pos === 'adverb') {
      const key = buildCanonicalKey('vocabulary', m.lemma || m.baseForm || m.text);
      const list = vocabBuckets.get(key) ?? [];
      list.push(occId);
      vocabBuckets.set(key, list);
    }
  }

  return {
    original: result.sentence.original,
    clauses:
      result.clauses?.map(({ id, startOffset, endOffset, original }) => ({
        id,
        startOffset,
        endOffset,
        original,
      })) ?? [
        {
          id: 'clause-1',
          startOffset: 0,
          endOffset: result.sentence.original.length,
          original: result.sentence.original,
        },
      ],
    morphemes,
    parseTree: result.sentence.parseTree,
    vocabularyRefs: Array.from(vocabBuckets.entries()).map(([canonicalKey, occurrenceIds]) => ({
      canonicalKey,
      occurrenceIds,
    })),
    grammarRefs: Array.from(grammarBuckets.entries()).map(([canonicalPattern, occurrenceIds]) => ({
      canonicalPattern,
      occurrenceIds,
    })),
  };
}
