import { ArchiveCategory, ArchiveItem, ExampleSentence } from '../types/hangul';

/**
 * Normalizes a Korean word, grammar pattern, or sentence into a stable canonical key
 * to prevent duplicate archive entries across conjugations or punctuation differences.
 */
export function buildCanonicalKey(category: ArchiveCategory, rawForm?: string | null): string {
  let clean = (rawForm ?? '')
    .normalize('NFC')
    .trim()
    .toLowerCase();

  if (category === 'grammar') {
    // Unify variants of grammar notation like "-(으)ㄹ 수 있다", "V+(으)ㄹ 수 있다", "(으)ㄹ수있다"
    clean = clean
      .replace(/^(v|a|adj|n|동사|형용사|명사)\s*\+\s*/gi, '')
      .replace(/[~—–-]/g, '-')
      .replace(/^-+/, '-')
      .replace(/\s+/g, ' ')
      .replace(/\.$/, '')
      .trim();
    // Collapse spaces inside grammar markers for looser matching
    const compact = clean.replace(/[\s()+\-]/g, '');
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
      .replace(/\b(vs\.?|và|and|과|와)\b/gi, '|')
      .replace(/\s+/g, '')
      .trim();
    return `comparison:${compact}`;
  }

  // vocabulary & phrase: strip trailing punctuation & normalize spaces
  clean = clean
    .replace(/[.!?。！？,，、"']/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Basic light stem check for 하다 verbs passed with trailing spaces or endings
  return `${category}:${clean}`;
}

export type DuplicateStatus =
  | { state: 'none' }
  | { state: 'exact'; existing: ArchiveItem; hasNewExample: boolean }
  | { state: 'homonym_possible'; existing: ArchiveItem[] };

/**
 * Checks whether a candidate item already exists in the user's archive.
 * Distinguishes exact canonical matches, matches with new examples, and possible homonyms.
 */
export function findArchiveDuplicate(
  archive: ArchiveItem[],
  candidate: {
    category: ArchiveCategory;
    dictionaryForm: string;
    korean: string;
    meaningVi: string;
    examples?: ExampleSentence[];
  }
): DuplicateStatus {
  const key = buildCanonicalKey(candidate.category, candidate.dictionaryForm || candidate.korean);
  const surfaceKey = buildCanonicalKey(candidate.category, candidate.korean);

  const exactMatches = archive.filter((item) => {
    if (item.category !== candidate.category) return false;
    return item.canonicalKey === key || item.canonicalKey === surfaceKey;
  });

  if (exactMatches.length === 0) {
    // Also detect verb/adjective roots embedded when dictionaryForm ends with 다
    const dictForm = candidate.dictionaryForm ?? '';
    if (candidate.category === 'vocabulary' && dictForm.endsWith('다')) {
      const stem = dictForm.slice(0, -1);
      const loose = archive.find(
        (item) =>
          item.category === 'vocabulary' &&
          (item.dictionaryForm === candidate.dictionaryForm ||
            (stem.length >= 2 && item.dictionaryForm === `${stem}다`))
      );
      if (loose) {
        return evaluateMatchMeaning(loose, candidate);
      }
    }
    return { state: 'none' };
  }

  const primary = exactMatches[0];
  return evaluateMatchMeaning(primary, candidate, exactMatches);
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
