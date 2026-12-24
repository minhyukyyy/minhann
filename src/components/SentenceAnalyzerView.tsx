import { useEffect, useMemo, useState } from 'react';
import { Bookmark, BookmarkCheck, History, Layers, Loader2, RefreshCw, Sparkles, Volume2, X } from 'lucide-react';
import {
  AnalysisResult,
  AnalyzerSubTab,
  ArchiveItem,
  GrammarAnalysisItem,
  Morpheme,
  SaveModalDraft,
  SyntaxNode,
  WordAnalysisItem,
} from '../types/hangul';
import { computePartialCoverage, findArchiveDuplicate, lookupArchiveKnowledge } from '../utils/archiveMatch';
import { getPosSpec } from '../utils/colorSystem';
import { speakKorean } from '../utils/tts';
import { ParseTreeViewer } from './ParseTreeViewer';
import { WordAnalyzerView } from './WordAnalyzerView';
import { GrammarAnalyzerView } from './GrammarAnalyzerView';

interface SentenceAnalyzerViewProps {
  result: AnalysisResult;
  archive: ArchiveItem[];
  selectedMorphemeId: string | null;
  selectedNodeId: string | null;
  onSelectMorpheme: (morpheme: Morpheme) => void;
  onSelectNode: (node: SyntaxNode) => void;
  onClearSelection: () => void;
  onRequestSave: (draft: SaveModalDraft) => void;
  onRequestBatchSave: (drafts: SaveModalDraft[]) => void;
  onOpenExistingArchive: (item: ArchiveItem) => void;
  onAnalyzeParagraphSentence?: (text: string) => void;
  onDeepAnalyzeAll?: () => void;
  onReanalyzeFresh?: (text: string) => void;
  onViewHistory?: (item: ArchiveItem) => void;
  isDeepAnalyzing?: boolean;
  onSubTabChange?: (tab: AnalyzerSubTab) => void;
}

export function SentenceAnalyzerView({
  result,
  archive,
  selectedMorphemeId,
  selectedNodeId,
  onSelectMorpheme,
  onSelectNode,
  onClearSelection,
  onRequestSave,
  onRequestBatchSave,
  onOpenExistingArchive,
  onAnalyzeParagraphSentence,
  onDeepAnalyzeAll,
  onReanalyzeFresh,
  onViewHistory,
  isDeepAnalyzing,
  onSubTabChange,
}: SentenceAnalyzerViewProps) {
  const [subTab, setSubTab] = useState<AnalyzerSubTab>('overview');
  const [detailWord, setDetailWord] = useState<WordAnalysisItem | null>(null);
  const [detailGrammar, setDetailGrammar] = useState<GrammarAnalysisItem | null>(null);
  useEffect(() => {
    setSubTab('overview');
    setDetailWord(null);
    setDetailGrammar(null);
    onSubTabChange?.('overview');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result.id]);
  const sentence = result.sentence!;

  // Highlight morphemes belonging to the selected syntax node
  const highlightedMorphemeIds = useMemo(() => {
    const set = new Set<string>();
    if (selectedMorphemeId) set.add(selectedMorphemeId);
    if (selectedNodeId && sentence.parseTree) {
      const search = (node: SyntaxNode) => {
        if (node.id === selectedNodeId) {
          node.morphemeIds.forEach((id) => set.add(id));
        }
        node.children?.forEach(search);
      };
      search(sentence.parseTree);
    }
    return set;
  }, [selectedMorphemeId, selectedNodeId, sentence.parseTree]);

  const sentenceDupStatus = findArchiveDuplicate(archive, {
    category: 'sentence',
    dictionaryForm: sentence.original,
    korean: sentence.original,
    meaningVi: sentence.naturalTranslationVi,
  });

  const partialCoverage = computePartialCoverage(
    archive,
    result.vocabularyList,
    result.grammarList
  );

  // Build deduplicated list of unsaved vocabulary + grammar drafts for 1-click batch save
  const unsavedBatchDrafts = useMemo<SaveModalDraft[]>(() => {
    const drafts: SaveModalDraft[] = [];
    for (const w of result.vocabularyList) {
      const dup = findArchiveDuplicate(archive, {
        category: 'vocabulary',
        dictionaryForm: w.dictionaryForm,
        korean: w.word,
        meaningVi: w.meaningInContextVi || w.meaningVi,
      });
      if (dup.state !== 'exact') {
        drafts.push({
          category: 'vocabulary',
          title: w.dictionaryForm,
          korean: w.dictionaryForm,
          dictionaryForm: w.dictionaryForm,
          canonicalKey: w.dictionaryForm,
          meaningVi: w.meaningInContextVi || w.meaningVi,
          meaningEn: w.meaningEn,
          romanization: w.romanization,
          pronunciation: w.pronunciation,
          explanationVi: w.detailedExplanationVi,
          topikLevel: w.topikLevel || 1,
          topic: w.topic || 'Từ vựng chung',
          examples:
            w.examples.length > 0
              ? w.examples
              : [{ korean: sentence.original, vietnamese: sentence.naturalTranslationVi }],
          wordSnapshot: w,
        });
      }
    }
    for (const g of result.grammarList) {
      const dup = findArchiveDuplicate(archive, {
        category: 'grammar',
        dictionaryForm: g.pattern,
        korean: g.pattern,
        meaningVi: g.meaningVi,
      });
      if (dup.state !== 'exact') {
        drafts.push({
          category: 'grammar',
          title: g.pattern,
          korean: g.pattern,
          dictionaryForm: g.pattern,
          canonicalKey: g.pattern,
          meaningVi: g.meaningVi,
          meaningEn: g.meaningEn,
          explanationVi: `${g.usageVi} ${g.attachmentRulesVi}`,
          topikLevel: g.topikLevel || 1,
          topic: g.topic || 'Ngữ pháp',
          examples:
            g.examples.length > 0
              ? g.examples
              : [{ korean: sentence.original, vietnamese: sentence.naturalTranslationVi }],
          grammarSnapshot: g,
        });
      }
    }
    return drafts;
  }, [archive, result.vocabularyList, result.grammarList, sentence.naturalTranslationVi, sentence.original]);

  const handleSaveSentence = () => {
    onRequestSave({
      category: 'sentence',
      title: sentence.original,
      korean: sentence.original,
      dictionaryForm: sentence.original,
      canonicalKey: sentence.original,
      meaningVi: sentence.naturalTranslationVi,
      meaningEn: sentence.englishTranslation,
      romanization: sentence.romanization,
      pronunciation: sentence.actualPronunciation,
      explanationVi:
        sentence.notesVi ||
        `Dịch sát nghĩa: ${sentence.literalTranslationVi}. Mức độ: TOPIK ${sentence.topikLevel}.`,
      topikLevel: sentence.topikLevel || 1,
      topic: sentence.politenessLevelVi || 'Câu mẫu',
      examples: [
        {
          korean: sentence.original,
          romanization: sentence.romanization,
          vietnamese: sentence.naturalTranslationVi,
        },
      ],
      sentenceSnapshot: result,
    });
  };

  const handleSaveWord = (w: WordAnalysisItem) => {
    onRequestSave({
      category: 'vocabulary',
      title: w.dictionaryForm,
      korean: w.dictionaryForm,
      dictionaryForm: w.dictionaryForm,
      canonicalKey: w.dictionaryForm,
      meaningVi: w.meaningInContextVi || w.meaningVi,
      meaningEn: w.meaningEn,
      romanization: w.romanization,
      pronunciation: w.pronunciation,
      explanationVi: w.detailedExplanationVi,
      topikLevel: w.topikLevel || 1,
      topic: w.topic || 'Từ vựng chung',
      examples:
        w.examples.length > 0
          ? w.examples
          : [{ korean: sentence.original, vietnamese: sentence.naturalTranslationVi }],
      wordSnapshot: w,
    });
  };

  const handleSaveGrammar = (g: GrammarAnalysisItem) => {
    onRequestSave({
      category: 'grammar',
      title: g.pattern,
      korean: g.pattern,
      dictionaryForm: g.pattern,
      canonicalKey: g.pattern,
      meaningVi: g.meaningVi,
      meaningEn: g.meaningEn,
      explanationVi: `${g.usageVi} ${g.attachmentRulesVi}`,
      topikLevel: g.topikLevel || 1,
      topic: g.topic || 'Ngữ pháp',
      examples:
        g.examples.length > 0
          ? g.examples
          : [{ korean: sentence.original, vietnamese: sentence.naturalTranslationVi }],
      grammarSnapshot: g,
    });
  };

  const tabs: { id: AnalyzerSubTab; label: string }[] = [
    { id: 'overview', label: 'Tổng quan & Cây cú pháp' },
    { id: 'words', label: `Hình vị (${sentence.morphemes.length})` },
    { id: 'grammar', label: `Ngữ pháp (${result.grammarList.length})` },
  ];

  return (
    <div className="space-y-5">
      {/* Spellcheck warning if detected */}
      {result.spellCheck?.hasIssue && (
        <div className="rounded-3xl border border-[#EAAF3E]/45 bg-[#FFDB7B]/30 p-4 text-sm dark:border-[#FFDB7B]/35 dark:bg-[#EAAF3E]/18">
          <div className="font-extrabold text-[#734A08] dark:text-[#FFE099]">
            Phát hiện có thể có lỗi chính tả / gõ phím
          </div>
          <div className="mt-1 grid gap-2 sm:grid-cols-2">
            <div>
              <span className="text-xs font-semibold text-[#735343] dark:text-[#D8BFA9]">Nội dung gốc:</span>
              <p className="font-korean font-semibold text-[#4E3629] dark:text-[#FDF3E7]">
                {result.spellCheck.original}
              </p>
            </div>
            <div>
              <span className="text-xs font-semibold text-[#735343] dark:text-[#D8BFA9]">Đề xuất sửa:</span>
              <p className="font-korean font-bold text-[#43561C] dark:text-[#D4E69E]">
                {result.spellCheck.suggested}
              </p>
            </div>
          </div>
          <p className="mt-1.5 text-xs text-[#6B4F3E] dark:text-[#E8D4C2]">
            {result.spellCheck.explanationVi}
          </p>
        </div>
      )}

      {/* Sentence Summary Card */}
      <div className="rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-5 shadow-[0_8px_28px_-12px_rgba(170,105,91,0.16)] sm:p-6 dark:border-[#523E33] dark:bg-[#2E231D]">
        <div className="flex flex-col gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#735343] dark:text-[#D8BFA9]">
              <span className="rounded-full bg-[#FEE8DD] px-2.5 py-0.5 font-extrabold text-[#B84A24] dark:bg-[#3A2C24] dark:text-[#FFB76D]">
                {result.contentTypeLabelVi}
              </span>
              {result.tier === 'structural' && (
                <span className="rounded-full bg-[#C8E4E8]/60 px-2 py-0.5 text-[10px] font-extrabold text-[#2D4F5C] dark:bg-[#6C909E]/30 dark:text-[#C8E4E8]">
                  Tầng 1 · Cấu trúc
                </span>
              )}
              {result.reusedFromArchive && (
                <span className="rounded-full bg-[#B2D0B5]/55 px-2 py-0.5 text-[10px] font-extrabold text-[#315236] dark:bg-[#9FAF64]/28 dark:text-[#D4E69E]">
                  Đã tái sử dụng Archive
                </span>
              )}
              <span className="tabular-nums font-bold">TOPIK {sentence.topikLevel}</span>
              {sentence.politenessLevelVi && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{sentence.politenessLevelVi}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {sentence.morphemes.length} hình vị · {result.grammarList.length} ngữ pháp
              </span>
              {partialCoverage.totalDetected > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums font-bold text-[#43561C] dark:text-[#D4E69E]">
                    Đã lưu {partialCoverage.totalSaved}/{partialCoverage.totalDetected} thành phần
                  </span>
                </>
              )}
            </div>

            <h2 className="font-korean mt-3 text-2xl font-bold leading-snug text-[#4E3629] sm:text-3xl dark:text-[#FDF3E7]">
              {sentence.original}
            </h2>

            <p className="mt-2.5 text-base font-extrabold text-[#4E3629] sm:text-lg dark:text-[#F6E9DC]">
              {sentence.naturalTranslationVi}
            </p>
            <p className="mt-1 text-xs font-medium text-[#735343] dark:text-[#D8BFA9]">
              Sát nghĩa: {sentence.literalTranslationVi}
            </p>

          </div>

          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:shrink-0">
            <button
              type="button"
              onClick={() => speakKorean(sentence.original, 'normal')}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD8C3] bg-[#F9E5CC]/45 px-3.5 py-2 text-xs font-bold text-[#5C412E] transition-colors hover:bg-[#F9E5CC]/85 whitespace-nowrap shrink-0 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#E8D4C2] dark:hover:bg-[#523E33]"
            >
              <Volume2 className="h-3.5 w-3.5 text-[#AA695B] dark:text-[#FFB76D]" />
              Nghe câu
            </button>
            {onDeepAnalyzeAll &&
              (result.vocabularyList.length > 0 || result.grammarList.length > 0) && (
                <button
                  type="button"
                  disabled={isDeepAnalyzing}
                  onClick={onDeepAnalyzeAll}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#ADCCD1]/80 bg-[#C8E4E8]/45 px-3.5 py-2 text-xs font-extrabold text-[#224452] transition-colors hover:bg-[#C8E4E8]/80 disabled:opacity-60 whitespace-nowrap shrink-0 dark:border-[#6C909E]/60 dark:bg-[#6C909E]/25 dark:text-[#C8E4E8]"
                >
                  {isDeepAnalyzing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  {isDeepAnalyzing
                    ? 'Đang phân tích sâu...'
                    : result.deepAnalyzed
                      ? 'Đã phân tích chi tiết'
                      : `Phân tích tất cả (${result.vocabularyList.length + result.grammarList.length})`}
                </button>
              )}
            {unsavedBatchDrafts.length > 0 && (
              <button
                type="button"
                onClick={() => onRequestBatchSave(unsavedBatchDrafts)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#F97940]/45 bg-[#FEE8DD]/80 px-3.5 py-2 text-xs font-extrabold text-[#B84A24] transition-colors hover:bg-[#FBC9AE]/70 whitespace-nowrap shrink-0 dark:border-[#FFB76D]/45 dark:bg-[#3A2C24] dark:text-[#FFB76D] dark:hover:bg-[#523E33]"
              >
                <Layers className="h-3.5 w-3.5" />
                Lưu nhanh ({unsavedBatchDrafts.length})
              </button>
            )}
            {onReanalyzeFresh && (
              <button
                type="button"
                onClick={() => onReanalyzeFresh(sentence.original)}
                title="Bỏ qua bộ nhớ đệm và phân tích lại bằng AI"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD8C3] bg-[#FFFDF9] px-3 py-2 text-xs font-bold text-[#6B4F3E] hover:bg-[#F9E5CC]/60 whitespace-nowrap shrink-0 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#E8D4C2]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Phân tích lại
              </button>
            )}
            {sentenceDupStatus.state === 'exact' && onViewHistory && (
              <button
                type="button"
                onClick={() => onViewHistory(sentenceDupStatus.existing)}
                title={`Xem lịch sử phiên bản (v${sentenceDupStatus.existing.currentVersion || 1})`}
                className="inline-flex items-center gap-1 rounded-full border border-[#EBD8C3] bg-[#FFFDF9] px-3 py-2 text-xs font-bold text-[#6B4F3E] hover:bg-[#F9E5CC]/60 whitespace-nowrap shrink-0 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#E8D4C2]"
              >
                <History className="h-3.5 w-3.5" />
                v{sentenceDupStatus.existing.currentVersion || 1}
              </button>
            )}
            {sentenceDupStatus.state === 'exact' ? (
              <button
                type="button"
                onClick={handleSaveSentence}
                title="Xem hoặc cập nhật bản phân tích chi tiết câu đã lưu"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#9FAF64]/55 bg-[#B2D0B5]/45 px-4 py-2 text-xs font-extrabold text-[#315236] transition-colors hover:bg-[#B2D0B5]/65 whitespace-nowrap shrink-0 dark:border-[#B2D0B5]/50 dark:bg-[#9FAF64]/28 dark:text-[#D4E69E]"
              >
                <BookmarkCheck className="h-3.5 w-3.5" />
                Cập nhật kiến thức đã lưu
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSaveSentence}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#DD5A28] px-4 py-2 text-xs font-extrabold text-white shadow-[0_4px_14px_-4px_rgba(221,90,40,0.45)] transition-colors hover:bg-[#C74B1C] whitespace-nowrap shrink-0 dark:bg-[#FFB76D] dark:text-[#2E1E14] dark:hover:bg-[#FFC785]"
              >
                <Bookmark className="h-3.5 w-3.5" />
                Lưu toàn câu
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Ambiguity or Confidence disclosure */}
      {result.ambiguities && result.ambiguities.length > 0 && (
        <div className="rounded-2xl border border-[#D8B69B]/60 bg-[#F9E5CC]/45 p-4 text-xs dark:border-[#523E33] dark:bg-[#3A2C24]">
          <div className="font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
            Các cách hiểu có thể xảy ra (nội dung có tính mơ hồ)
          </div>
          <ul className="mt-2 space-y-1.5 text-[#6B4F3E] dark:text-[#E8D4C2]">
            {result.ambiguities.map((amb, idx) => (
              <li key={idx}>
                <strong className="font-bold">{amb.interpretationVi}</strong> — {amb.reasonVi}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Paragraph breakdown */}
      {result.paragraphSentences && result.paragraphSentences.length > 1 && (
        <div className="rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-5 shadow-[0_6px_24px_-10px_rgba(170,105,91,0.14)] dark:border-[#523E33] dark:bg-[#2E231D]">
          <h3 className="text-sm font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
            Các câu trong đoạn văn ({result.paragraphSentences.length} câu)
          </h3>
          <div className="mt-3 divide-y divide-dashed divide-[#EBD8C3] dark:divide-[#523E33]">
            {result.paragraphSentences.map((ps, idx) => (
              <div key={idx} className="flex flex-wrap items-start justify-between gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="font-korean text-sm font-bold text-[#4E3629] dark:text-[#FDF3E7]">
                    {ps.original}
                  </div>
                  <div className="mt-0.5 text-xs text-[#735343] dark:text-[#D8BFA9]">
                    {ps.translationVi}
                  </div>
                </div>
                {onAnalyzeParagraphSentence && (
                  <button
                    type="button"
                    onClick={() => onAnalyzeParagraphSentence(ps.original)}
                    className="rounded-full border border-[#EBD8C3] bg-[#FEE8DD]/60 px-3 py-1.5 text-xs font-bold text-[#B84A24] hover:bg-[#FBC9AE]/70 whitespace-nowrap shrink-0 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#FFB76D]"
                  >
                    Phân tích câu này
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pill View Switcher Tabs */}
      <div
        role="tablist"
        aria-label="Chế độ xem phân tích câu"
        className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-3xl border border-[#EBD8C3] bg-[#F9E5CC]/55 p-1 sm:rounded-full dark:border-[#523E33] dark:bg-[#2E231D]"
      >
        {tabs.map((tab) => {
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setSubTab(tab.id);
                onSubTabChange?.(tab.id);
              }}
              className={`rounded-full px-4 py-1.5 text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#FFFFFF] text-[#B84A24] shadow-[0_2px_8px_-2px_rgba(170,105,91,0.2)] dark:bg-[#523E33] dark:text-[#FFB76D]'
                  : 'text-[#735343] hover:text-[#4E3629] dark:text-[#D8BFA9] dark:hover:text-[#FDF3E7]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Sub-Tab 1: Overview */}
      {subTab === 'overview' && (
        <div className="space-y-6">
          {sentence.notesVi && (
            <div className="rounded-3xl border border-[#EBD8C3] bg-[#FEE8DD]/45 p-5 text-sm leading-relaxed text-[#5C412E] dark:border-[#523E33] dark:bg-[#3A2C24]/75 dark:text-[#E8D4C2]">
              <h3 className="mb-1.5 text-sm font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
                Ghi chú ngôn ngữ học
              </h3>
              <p>{sentence.notesVi}</p>
            </div>
          )}

          {/* Full Curved Parse Tree (Mirinae-style) */}
          <ParseTreeViewer
            morphemes={sentence.morphemes}
            root={sentence.parseTree}
            vocabularyList={result.vocabularyList}
            grammarList={result.grammarList}
            sentenceOriginal={sentence.original}
            sentenceTranslationVi={sentence.naturalTranslationVi}
            archive={archive}
            selectedNodeId={selectedNodeId}
            selectedMorphemeId={selectedMorphemeId}
            onSelectNode={onSelectNode}
            onSelectMorpheme={onSelectMorpheme}
            onClearSelection={onClearSelection}
            onRequestSave={onRequestSave}
            onOpenExistingArchive={onOpenExistingArchive}
          />

          {/* Detected Vocabulary Highlights */}
          {result.vocabularyList.length > 0 && (
            <div>
              <h3 className="mb-3 px-1 text-sm font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
                Từ vựng nổi bật trong câu
              </h3>
              <div className="grid gap-3.5 md:grid-cols-2">
                {result.vocabularyList.map((w) => {
                  const knowledge = lookupArchiveKnowledge(archive, {
                    category: 'vocabulary',
                    form: w.dictionaryForm || w.word,
                    meaningVi: w.meaningInContextVi || w.meaningVi,
                  });
                  return (
                    <div
                      key={w.id}
                      className="flex flex-col justify-between rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-4.5 shadow-[0_4px_18px_-10px_rgba(170,105,91,0.16)] dark:border-[#523E33] dark:bg-[#2E231D]"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-korean text-lg font-bold text-[#4E3629] dark:text-[#FDF3E7]">
                                {w.dictionaryForm}
                              </span>
                              {knowledge.status === 'saved_deep' && (
                                <span className="rounded-full bg-[#B2D0B5]/55 px-2 py-0.5 text-[10px] font-extrabold text-[#315236] dark:bg-[#9FAF64]/28 dark:text-[#D4E69E]">
                                  Đã lưu (Sâu)
                                </span>
                              )}
                              {knowledge.status === 'saved_basic' && (
                                <span className="rounded-full bg-[#FFDB7B]/55 px-2 py-0.5 text-[10px] font-extrabold text-[#734A08] dark:bg-[#EAAF3E]/25 dark:text-[#FFE099]">
                                  Đã lưu (Cơ bản)
                                </span>
                              )}
                              {knowledge.status === 'new' && (
                                <span className="rounded-full bg-[#C8E4E8]/55 px-2 py-0.5 text-[10px] font-extrabold text-[#2D4F5C] dark:bg-[#6C909E]/25 dark:text-[#C8E4E8]">
                                  Mới
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 text-xs font-semibold text-[#735343] dark:text-[#D8BFA9]">
                              {w.posLabelVi} · TOPIK {w.topikLevel}
                              {w.topic ? ` · ${w.topic}` : ''}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => speakKorean(w.dictionaryForm, 'normal')}
                            aria-label={`Nghe phát âm ${w.dictionaryForm}`}
                            className="rounded-full bg-[#F9E5CC]/55 p-1.5 text-[#735343] hover:bg-[#FEE8DD] hover:text-[#B84A24] dark:bg-[#3A2C24] dark:text-[#D8BFA9]"
                          >
                            <Volume2 className="h-4 w-4" />
                          </button>
                        </div>
                        <p className="mt-2 text-sm font-extrabold text-[#4E3629] dark:text-[#F6E9DC]">
                          {w.meaningInContextVi || w.meaningVi}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[#735343] dark:text-[#D8BFA9]">
                          {w.detailedExplanationVi}
                        </p>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-[#EBD8C3] pt-2.5 text-xs dark:border-[#523E33]">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setDetailWord(w)}
                            className="font-bold text-[#2D4F5C] hover:underline whitespace-nowrap shrink-0 dark:text-[#C8E4E8]"
                          >
                            Xem chi tiết →
                          </button>
                          {knowledge.item && (
                            <button
                              type="button"
                              onClick={() => onOpenExistingArchive(knowledge.item!)}
                              className="font-bold text-[#6B4F3E] hover:underline whitespace-nowrap shrink-0 dark:text-[#E8D4C2]"
                            >
                              Xem đã lưu
                            </button>
                          )}
                        </div>
                        {knowledge.item ? (
                          <button
                            type="button"
                            onClick={() => handleSaveWord(w)}
                            className="rounded-full bg-[#B2D0B5]/45 px-3 py-1 font-bold text-[#315236] hover:bg-[#B2D0B5]/70 whitespace-nowrap shrink-0 dark:bg-[#9FAF64]/28 dark:text-[#D4E69E]"
                          >
                            Cập nhật
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleSaveWord(w)}
                            className="rounded-full bg-[#FEE8DD] px-3 py-1 font-bold text-[#B84A24] hover:bg-[#FBC9AE]/75 whitespace-nowrap shrink-0 dark:bg-[#3A2C24] dark:text-[#FFB76D]"
                          >
                            Lưu từ vựng
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Sub-Tab 2: Morpheme Table */}
      {subTab === 'words' && (
        <div className="overflow-hidden rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] shadow-[0_6px_24px_-10px_rgba(170,105,91,0.14)] dark:border-[#523E33] dark:bg-[#2E231D]">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#EBD8C3] bg-[#F9E5CC]/45 text-xs font-extrabold text-[#5C412E] dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#E8D4C2]">
                  <th className="px-4 py-3">Hình vị</th>
                  <th className="px-4 py-3">Dạng gốc</th>
                  <th className="px-4 py-3">Loại từ</th>
                  <th className="px-4 py-3">Nghĩa / Chức năng</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {sentence.morphemes.map((m) => {
                  const spec = getPosSpec(m.pos);
                  const isActive = highlightedMorphemeIds.has(m.id);
                  return (
                    <tr
                      key={m.id}
                      onClick={() => onSelectMorpheme(m)}
                      className={`cursor-pointer border-b border-[#EBD8C3]/70 transition-colors last:border-b-0 dark:border-[#523E33]/80 ${
                        isActive
                          ? 'bg-[#FEE8DD]/70 dark:bg-[#523E33]/65'
                          : 'hover:bg-[#F9E5CC]/25 dark:hover:bg-[#3A2C24]/60'
                      }`}
                    >
                      <td className="px-4 py-3">
                        <span className="font-korean text-base font-bold text-[#4E3629] dark:text-[#FDF3E7]">
                          {m.text}
                        </span>
                        {m.isContracted && (
                          <div className="mt-0.5 text-[11px] font-semibold text-[#734A08] dark:text-[#FFE099]">
                            Co rút từ {m.surfaceWord}
                          </div>
                        )}
                      </td>
                      <td className="font-korean px-4 py-3 text-[#6B4F3E] dark:text-[#E8D4C2]">
                        {m.baseForm}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2 text-xs">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: spec.hex }}
                            aria-hidden="true"
                          />
                          <span className="font-mono text-[11px] font-bold text-[#735343] dark:text-[#D8BFA9]">
                            {spec.shortCode}
                          </span>
                          <span className="text-[#5C412E] dark:text-[#E8D4C2]">{m.posLabelVi}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-[#4E3629] dark:text-[#FDF3E7]">{m.meaningVi}</div>
                        <div className="text-xs text-[#735343] dark:text-[#D8BFA9]">{m.functionVi}</div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectMorpheme(m);
                          }}
                          className="rounded-full bg-[#FEE8DD] px-3 py-1 text-xs font-bold text-[#B84A24] hover:bg-[#FBC9AE]/75 whitespace-nowrap dark:bg-[#3A2C24] dark:text-[#FFB76D]"
                        >
                          Chi tiết
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-Tab 3: Grammar List */}
      {subTab === 'grammar' && (
        <div className="grid gap-4 md:grid-cols-2">
          {result.grammarList.length === 0 ? (
            <div className="col-span-full rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-6 text-center text-sm text-[#735343] dark:border-[#523E33] dark:bg-[#2E231D] dark:text-[#D8BFA9]">
              Không phát hiện mẫu ngữ pháp riêng biệt cho câu này.
            </div>
          ) : (
            result.grammarList.map((g) => {
              const knowledge = lookupArchiveKnowledge(archive, {
                category: 'grammar',
                form: g.canonicalPattern || g.pattern,
                meaningVi: g.meaningVi,
              });
              return (
                <div
                  key={g.id}
                  className="flex flex-col justify-between rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-5 shadow-[0_6px_24px_-10px_rgba(170,105,91,0.14)] dark:border-[#523E33] dark:bg-[#2E231D]"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#735343] dark:text-[#D8BFA9]">
                          <span>{g.name} · TOPIK {g.topikLevel}</span>
                          {knowledge.status === 'saved_deep' && (
                            <span className="rounded-full bg-[#B2D0B5]/55 px-2 py-0.5 text-[10px] font-extrabold text-[#315236] dark:bg-[#9FAF64]/28 dark:text-[#D4E69E]">
                              Đã lưu (Sâu)
                            </span>
                          )}
                          {knowledge.status === 'saved_basic' && (
                            <span className="rounded-full bg-[#FFDB7B]/55 px-2 py-0.5 text-[10px] font-extrabold text-[#734A08] dark:bg-[#EAAF3E]/25 dark:text-[#FFE099]">
                              Đã lưu (Cơ bản)
                            </span>
                          )}
                          {knowledge.status === 'new' && (
                            <span className="rounded-full bg-[#C8E4E8]/55 px-2 py-0.5 text-[10px] font-extrabold text-[#2D4F5C] dark:bg-[#6C909E]/25 dark:text-[#C8E4E8]">
                              Mới
                            </span>
                          )}
                        </div>
                        <h4 className="font-korean mt-0.5 text-lg font-bold text-[#4E3629] dark:text-[#FDF3E7]">
                          {g.pattern}
                        </h4>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setDetailGrammar(g)}
                          className="rounded-full bg-[#C8E4E8]/50 px-2.5 py-1 text-xs font-bold text-[#2D4F5C] hover:bg-[#C8E4E8]/80 whitespace-nowrap dark:bg-[#6C909E]/25 dark:text-[#C8E4E8]"
                        >
                          Chi tiết
                        </button>
                        {knowledge.item ? (
                          <button
                            type="button"
                            onClick={() => handleSaveGrammar(g)}
                            className="rounded-full bg-[#B2D0B5]/45 px-3 py-1 text-xs font-bold text-[#315236] hover:bg-[#B2D0B5]/70 whitespace-nowrap shrink-0 dark:bg-[#9FAF64]/28 dark:text-[#D4E69E]"
                          >
                            Cập nhật
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleSaveGrammar(g)}
                            className="rounded-full bg-[#FEE8DD] px-3 py-1 text-xs font-bold text-[#B84A24] hover:bg-[#FBC9AE]/75 whitespace-nowrap shrink-0 dark:bg-[#3A2C24] dark:text-[#FFB76D]"
                          >
                            Lưu
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="mt-2 inline-block rounded-full bg-[#F9E5CC]/55 px-3 py-0.5 font-mono text-xs font-bold text-[#5C412E] dark:bg-[#3A2C24] dark:text-[#F6E2C7]">
                      {g.formula}
                    </p>
                    <p className="mt-2 text-sm font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
                      {g.meaningVi}
                    </p>
                    <p className="mt-0.5 text-xs text-[#8C6B59] dark:text-[#C9B09A]">
                      EN: {g.meaningEn}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-[#6B4F3E] dark:text-[#E8D4C2]">
                      {g.usageVi}
                    </p>
                    <p className="mt-1.5 text-xs text-[#735343] dark:text-[#D8BFA9]">
                      <strong>Kết hợp:</strong> {g.attachmentRulesVi}
                    </p>

                    {g.examples[0] && (
                      <div className="mt-3 rounded-2xl bg-[#F9E5CC]/40 px-3.5 py-2.5 text-xs dark:bg-[#3A2C24]">
                        <div className="font-korean font-bold text-[#4E3629] dark:text-[#FDF3E7]">
                          {g.examples[0].korean}
                        </div>
                        <div className="mt-0.5 text-[#735343] dark:text-[#D8BFA9]">
                          {g.examples[0].vietnamese}
                        </div>
                      </div>
                    )}

                    {g.similarGrammar && g.similarGrammar.length > 0 && (
                      <div className="mt-3 border-t border-dashed border-[#EBD8C3] pt-2.5 text-xs dark:border-[#523E33]">
                        <span className="font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
                          Tương tự:{' '}
                        </span>
                        {g.similarGrammar.map((sim, idx) => (
                          <span key={idx} className="text-[#735343] dark:text-[#D8BFA9]">
                            <strong className="font-korean font-bold text-[#5C412E] dark:text-[#E8D4C2]">
                              {sim.pattern}
                            </strong>{' '}
                            — {sim.differenceVi}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Full Detail Modal for clicked Vocabulary / Grammar inside a sentence */}
      {(detailWord || detailGrammar) && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#231A15]/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            setDetailWord(null);
            setDetailGrammar(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] w-full max-w-4xl overflow-y-auto rounded-3xl border border-[#EBD8C3] bg-[#FFF8F0] p-4 shadow-2xl sm:p-5 dark:border-[#523E33] dark:bg-[#231A15]"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#735343] dark:text-[#D8BFA9]">
                Chi tiết kiến thức trong câu
              </span>
              <button
                type="button"
                onClick={() => {
                  setDetailWord(null);
                  setDetailGrammar(null);
                }}
                aria-label="Đóng chi tiết"
                className="rounded-full p-1.5 text-[#8C6B59] hover:bg-[#FEE8DD]/70 dark:text-[#D8BFA9] dark:hover:bg-[#3A2C24]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {detailWord && (
              <WordAnalyzerView
                result={{
                  id: `inline-w-${detailWord.id}`,
                  inputRaw: detailWord.dictionaryForm,
                  detectedLanguage: 'Korean',
                  contentType: 'word',
                  contentTypeLabelVi: 'Từ vựng (Word)',
                  confidence: 'high',
                  wordDetail: detailWord,
                  vocabularyList: [],
                  grammarList: [],
                  analyzedAt: result.analyzedAt,
                }}
                archive={archive}
                onRequestSave={onRequestSave}
                onOpenExistingArchive={onOpenExistingArchive}
              />
            )}
            {detailGrammar && (
              <GrammarAnalyzerView
                result={{
                  id: `inline-g-${detailGrammar.id}`,
                  inputRaw: detailGrammar.pattern,
                  detectedLanguage: 'Korean',
                  contentType: 'grammar',
                  contentTypeLabelVi: 'Ngữ pháp (Grammar)',
                  confidence: 'high',
                  grammarDetail: detailGrammar,
                  vocabularyList: [],
                  grammarList: [],
                  analyzedAt: result.analyzedAt,
                }}
                archive={archive}
                onRequestSave={onRequestSave}
                onOpenExistingArchive={onOpenExistingArchive}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
