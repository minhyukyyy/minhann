import { ArchiveItem, ReviewExercise } from '../types/hangul';

function deterministicShuffle<T>(arr: T[], seed: number): T[] {
  const copy = [...arr];
  let s = Math.abs(seed) || 1;
  for (let i = copy.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) % 4294967296;
    const j = s % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getDistractors(target: ArchiveItem, pool: ArchiveItem[], field: 'meaningVi' | 'korean', seed: number): string[] {
  const candidates = pool
    .filter((item) => item.id !== target.id && item[field].trim() !== target[field].trim())
    .map((item) => item[field].trim());

  const unique = Array.from(new Set(candidates));
  const fallbackPool =
    field === 'meaningVi'
      ? ['Học tập, nghiên cứu', 'Thư viện', 'Có thể làm gì đó', 'Nhanh nhạy, tinh ý', 'Gặp gỡ bạn bè', 'Ăn cơm ngon miệng']
      : ['학교', '도서관', '먹다', '공부하다', '열심히', '마시다'];

  for (const fb of fallbackPool) {
    if (unique.length >= 3) break;
    if (fb !== target[field].trim() && !unique.includes(fb)) {
      unique.push(fb);
    }
  }

  return deterministicShuffle(unique, seed).slice(0, 3);
}

/**
 * Builds an adaptive review exercise tailored to the knowledge category
 * (Vocabulary, Grammar, Sentence, Phrase/Idiom, Comparison).
 */
export function buildExerciseForItem(
  item: ArchiveItem,
  allItems: ArchiveItem[],
  index: number
): ReviewExercise {
  const seed = index * 97 + item.korean.length * 31 + item.srs.totalReviews * 13;
  const firstExample = item.examples[0];

  if (item.category === 'vocabulary') {
    const mode = index % 4;
    if (mode === 0) {
      // Korean -> Vietnamese recall flashcard
      return {
        id: `ex-${item.id}-${index}`,
        itemId: item.id,
        category: item.category,
        kind: 'flashcard_ko_vi',
        promptLabelVi: 'Từ vựng · Nhớ nghĩa tiếng Việt',
        questionMain: item.korean,
        questionSub: item.romanization,
        audioText: item.korean,
        hint: firstExample ? `Ví dụ: ${firstExample.korean}` : `TOPIK ${item.topikLevel} · ${item.topic}`,
        correctAnswer: item.meaningVi,
        expectedDisplay: `${item.meaningVi}${item.meaningEn ? ` (${item.meaningEn})` : ''}`,
        explanationVi: item.explanationVi,
        contextSentence: firstExample?.korean,
      };
    }
    if (mode === 1) {
      // Multiple choice meaning
      const distractors = getDistractors(item, allItems, 'meaningVi', seed);
      const options = deterministicShuffle([item.meaningVi, ...distractors], seed + 7);
      return {
        id: `ex-${item.id}-${index}`,
        itemId: item.id,
        category: item.category,
        kind: 'multiple_choice',
        promptLabelVi: 'Từ vựng · Chọn nghĩa chính xác',
        questionMain: item.korean,
        questionSub: item.romanization,
        audioText: item.korean,
        hint: item.wordSnapshot?.wordFormation ? `Cấu tạo: ${item.wordSnapshot.wordFormation}` : undefined,
        options,
        correctAnswer: item.meaningVi,
        expectedDisplay: item.meaningVi,
        explanationVi: item.explanationVi,
      };
    }
    if (mode === 2 && firstExample && firstExample.korean.includes(item.dictionaryForm.replace(/다$/, ''))) {
      // Fill blank in context sentence
      const stem = item.dictionaryForm.replace(/다$/, '');
      const blanked = firstExample.korean.replace(new RegExp(`${stem}\\S*`), '______');
      return {
        id: `ex-${item.id}-${index}`,
        itemId: item.id,
        category: item.category,
        kind: 'fill_blank',
        promptLabelVi: 'Từ vựng · Điền từ vào câu',
        questionMain: blanked,
        questionSub: firstExample.vietnamese,
        hint: `Dạng từ điển bắt đầu bằng "${item.korean.charAt(0)}" (${item.meaningVi})`,
        correctAnswer: item.dictionaryForm,
        expectedDisplay: item.dictionaryForm,
        explanationVi: `Câu đầy đủ: ${firstExample.korean} — ${firstExample.vietnamese}`,
      };
    }
    // Vietnamese -> Korean flashcard
    return {
      id: `ex-${item.id}-${index}`,
      itemId: item.id,
      category: item.category,
      kind: 'listening_recall',
      promptLabelVi: 'Từ vựng · Nghe & nhớ từ',
      questionMain: item.meaningVi,
      questionSub: `Gợi ý loại từ: ${item.wordSnapshot?.posLabelVi ?? item.topic}`,
      audioText: item.korean,
      hint: `Âm đầu: ${item.korean.slice(0, 1)}... (${item.korean.length} ký tự)`,
      correctAnswer: item.korean,
      expectedDisplay: `${item.korean} (${item.romanization ?? ''})`,
      explanationVi: item.explanationVi,
    };
  }

  if (item.category === 'grammar') {
    const mode = index % 3;
    const conj = item.grammarSnapshot?.examples[0];
    if (mode === 0) {
      return {
        id: `ex-${item.id}-${index}`,
        itemId: item.id,
        category: item.category,
        kind: 'flashcard_ko_vi',
        promptLabelVi: 'Ngữ pháp · Giải thích cấu trúc',
        questionMain: item.korean,
        questionSub: item.grammarSnapshot?.formula,
        audioText: conj?.korean,
        hint: item.grammarSnapshot?.attachmentRulesVi,
        correctAnswer: item.meaningVi,
        expectedDisplay: item.meaningVi,
        explanationVi: item.explanationVi,
        contextSentence: conj ? `${conj.korean} (${conj.vietnamese})` : undefined,
      };
    }
    if (mode === 1) {
      const distractors = getDistractors(item, allItems, 'meaningVi', seed + 5);
      return {
        id: `ex-${item.id}-${index}`,
        itemId: item.id,
        category: item.category,
        kind: 'grammar_choice',
        promptLabelVi: 'Ngữ pháp · Chọn ý nghĩa đúng',
        questionMain: item.korean,
        questionSub: conj ? `Ví dụ: ${conj.korean}` : undefined,
        options: deterministicShuffle([item.meaningVi, ...distractors], seed + 11),
        correctAnswer: item.meaningVi,
        expectedDisplay: item.meaningVi,
        explanationVi: item.explanationVi,
      };
    }
    return {
      id: `ex-${item.id}-${index}`,
      itemId: item.id,
      category: item.category,
      kind: 'conjugation',
      promptLabelVi: 'Ngữ pháp · Nhớ công thức & ví dụ',
      questionMain: item.meaningVi,
      questionSub: `TOPIK ${item.topikLevel} · ${item.topic}`,
      hint: item.grammarSnapshot?.formula ? `Công thức chứa "${item.korean.slice(0, 4)}"` : undefined,
      correctAnswer: item.korean,
      expectedDisplay: `${item.korean} — ${item.grammarSnapshot?.formula ?? ''}`,
      explanationVi: item.explanationVi,
    };
  }

  if (item.category === 'sentence') {
    const words = item.korean.split(/\s+/).filter(Boolean);
    if (index % 2 === 1 && words.length >= 3 && words.length <= 8) {
      const bank = deterministicShuffle(words, seed + 19);
      return {
        id: `ex-${item.id}-${index}`,
        itemId: item.id,
        category: item.category,
        kind: 'word_order',
        promptLabelVi: 'Câu hoàn chỉnh · Sắp xếp từ thành câu',
        questionMain: item.meaningVi,
        questionSub: 'Nhấp theo thứ tự đúng để tạo câu tiếng Hàn hoàn chỉnh',
        audioText: item.korean,
        hint: `Bắt đầu bằng "${words[0]}"`,
        wordBank: bank,
        correctAnswer: item.korean,
        expectedDisplay: item.korean,
        explanationVi: item.explanationVi,
      };
    }
    return {
      id: `ex-${item.id}-${index}`,
      itemId: item.id,
      category: item.category,
      kind: 'flashcard_ko_vi',
      promptLabelVi: 'Câu hoàn chỉnh · Nhớ nghĩa câu',
      questionMain: item.korean,
      questionSub: item.romanization,
      audioText: item.korean,
      hint: item.sentenceSnapshot?.sentence?.literalTranslationVi
        ? `Dịch sát nghĩa: ${item.sentenceSnapshot.sentence.literalTranslationVi}`
        : undefined,
      correctAnswer: item.meaningVi,
      expectedDisplay: item.meaningVi,
      explanationVi: item.explanationVi,
    };
  }

  if (item.category === 'comparison') {
    const tip = item.comparisonSnapshot?.summaryTipVi || item.explanationVi;
    return {
      id: `ex-${item.id}-${index}`,
      itemId: item.id,
      category: item.category,
      kind: 'comparison_pick',
      promptLabelVi: 'So sánh · Phân biệt cách dùng',
      questionMain: item.title,
      questionSub: 'Hãy nhớ lại điểm khác biệt cốt lõi và ví dụ minh họa.',
      hint: item.comparisonSnapshot?.items[0]?.coreNuanceVi,
      correctAnswer: tip,
      expectedDisplay: tip,
      explanationVi: item.explanationVi,
    };
  }

  // Phrase / Idiom
  return {
    id: `ex-${item.id}-${index}`,
    itemId: item.id,
    category: item.category,
    kind: 'flashcard_ko_vi',
    promptLabelVi: 'Cụm từ & Thành ngữ · Nhớ nghĩa',
    questionMain: item.korean,
    questionSub: item.romanization,
    audioText: item.korean,
    hint: firstExample ? `Ngữ cảnh: ${firstExample.korean}` : undefined,
    correctAnswer: item.meaningVi,
    expectedDisplay: item.meaningVi,
    explanationVi: item.explanationVi,
  };
}

export function buildReviewSession(dueItems: ArchiveItem[], allItems: ArchiveItem[]): ReviewExercise[] {
  return dueItems.map((item, idx) => buildExerciseForItem(item, allItems, idx));
}
