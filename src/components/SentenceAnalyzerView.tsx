import { useEffect, useMemo, useState } from 'react';
import { Bookmark, BookmarkCheck, Check, Layers, Volume2 } from 'lucide-react';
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
import { computePartialCoverage, findArchiveDuplicate } from '../utils/archiveMatch';
import { getColorClasses, getPosSpec } from '../utils/colorSystem';
import { speakKorean } from '../utils/tts';
import { ColorLegend } from './ColorLegend';
import { ParseTreeViewer } from './ParseTreeViewer';

interface SentenceAnalyzerViewProps {
  result: AnalysisResult;
  archive: ArchiveItem[];
  selectedMorphemeId: string | null;
  selectedNodeId: string | null;
  onSelectMorpheme: (morpheme: Morpheme) => void;
  onSelectNode: (node: SyntaxNode) => void;
  onRequestSave: (draft: SaveModalDraft) => void;
  onRequestBatchSave: (drafts: SaveModalDraft[]) => void;
  onOpenExistingArchive: (item: ArchiveItem) => void;
  onAnalyzeParagraphSentence?: (text: string) => void;
}

export function SentenceAnalyzerView({
  result,
  archive,
  selectedMorphemeId,
  selectedNodeId,
  onSelectMorpheme,
  onSelectNode,
  onRequestSave,
  onRequestBatchSave,
  onOpenExistingArchive,
  onAnalyzeParagraphSentence,
}: SentenceAnalyzerViewProps) {
  const [subTab, setSubTab] = useState<AnalyzerSubTab>('overview');
  useEffect(() => {
    setSubTab('overview');
  }, [result.id]);
  const sentence = result.sentence!;

  // Group morphemes by surface word for clean visual clustering
  const groupedSurfaceWords = useMemo(() => {
    const map = new Map<number, { surfaceWord: string; morphemes: Morpheme[] }>();
    for (const m of sentence.morphemes) {
      const existing = map.get(m.surfaceIndex);
      if (existing) {
        existing.morphemes.push(m);
      } else {
        map.set(m.surfaceIndex, { surfaceWord: m.surfaceWord, morphemes: [m] });
      }
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([, val]) => val);
  }, [sentence.morphemes]);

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

  // Determine which morpheme chips already exist in Archive for instant visual scan
  const savedMorphemeIds = useMemo(() => {
    const set = new Set<string>();
    for (const m of sentence.morphemes) {
      const cat = m.pos === 'ending' || m.pos === 'particle' ? 'grammar' : 'vocabulary';
      const dup = findArchiveDuplicate(archive, {
        category: cat,
        dictionaryForm: m.baseForm || m.text,
        korean: m.text,
        meaningVi: m.meaningVi,
      });
      if (dup.state === 'exact') {
        set.add(m.id);
      }
    }
    return set;
  }, [archive, sentence.morphemes]);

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
        <div className="rounded-lg border border-[#D97706]/30 bg-[#D97706]/5 p-4 text-sm dark:border-[#FBBF24]/30 dark:bg-[#D97706]/10">
          <div className="font-semibold text-[#B45309] dark:text-[#FCD34D]">
            Phát hiện có thể có lỗi chính tả / gõ phím
          </div>
          <div className="mt-1 grid gap-2 sm:grid-cols-2">
            <div>
              <span className="text-xs text-[#525B6B] dark:text-[#94A3B8]">Nội dung gốc:</span>
              <p className="font-korean text-[#111827] dark:text-[#F3F4F6]">
                {result.spellCheck.original}
              </p>
            </div>
            <div>
              <span className="text-xs text-[#525B6B] dark:text-[#94A3B8]">Đề xuất sửa:</span>
              <p className="font-korean font-medium text-[#15803D] dark:text-[#86EFAC]">
                {result.spellCheck.suggested}
              </p>
            </div>
          </div>
          <p className="mt-1.5 text-xs text-[#525B6B] dark:text-[#CBD5E1]">
            {result.spellCheck.explanationVi}
          </p>
        </div>
      )}

      {/* Sentence Summary Card */}
      <div className="rounded-xl border border-[#E2E6EC] bg-[#FFFFFF] p-5 sm:p-6 dark:border-[#243044] dark:bg-[#131A26]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#525B6B] dark:text-[#94A3B8]">
              <span className="font-medium text-[#1E3A8A] dark:text-[#60A5FA]">
                {result.contentTypeLabelVi}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">TOPIK {sentence.topikLevel}</span>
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
                  <span className="tabular-nums">
                    Đã lưu {partialCoverage.totalSaved}/{partialCoverage.totalDetected} thành phần
                  </span>
                </>
              )}
            </div>

            <h2 className="font-korean mt-2.5 text-2xl font-semibold leading-snug text-[#111827] sm:text-3xl dark:text-[#F3F4F6]">
              {sentence.original}
            </h2>

            <p className="mt-2.5 text-base font-medium text-[#111827] sm:text-lg dark:text-[#E2E8F0]">
              {sentence.naturalTranslationVi}
            </p>
            <p className="mt-1 text-xs text-[#525B6B] dark:text-[#94A3B8]">
              Sát nghĩa: {sentence.literalTranslationVi}
            </p>

            <div className="mt-3 flex flex-col gap-0.5 font-mono text-xs text-[#525B6B] dark:text-[#94A3B8]">
              <span>{sentence.romanization}</span>
              <span className="font-korean">Phát âm: [{sentence.actualPronunciation}]</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => speakKorean(sentence.original, 'normal')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E6EC] px-3 py-2 text-xs font-medium text-[#374151] transition-colors hover:bg-[#F3F4F6] whitespace-nowrap shrink-0 dark:border-[#243044] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B]"
            >
              <Volume2 className="h-3.5 w-3.5" />
              Nghe câu
            </button>
            <button
              type="button"
              onClick={() => speakKorean(sentence.original, 'slow')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E6EC] px-3 py-2 text-xs font-medium text-[#374151] transition-colors hover:bg-[#F3F4F6] whitespace-nowrap shrink-0 dark:border-[#243044] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B]"
            >
              Nghe chậm
            </button>
            {unsavedBatchDrafts.length > 0 && (
              <button
                type="button"
                onClick={() => onRequestBatchSave(unsavedBatchDrafts)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E3A8A]/35 bg-[#1E3A8A]/5 px-3 py-2 text-xs font-medium text-[#1E3A8A] transition-colors hover:bg-[#1E3A8A]/10 whitespace-nowrap shrink-0 dark:border-[#60A5FA]/40 dark:bg-[#1E3A8A]/20 dark:text-[#93C5FD]"
              >
                <Layers className="h-3.5 w-3.5" />
                Lưu nhanh ({unsavedBatchDrafts.length})
              </button>
            )}
            {sentenceDupStatus.state === 'exact' ? (
              <button
                type="button"
                onClick={() => onOpenExistingArchive(sentenceDupStatus.existing)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#16A34A]/35 bg-[#16A34A]/10 px-3.5 py-2 text-xs font-medium text-[#15803D] transition-colors hover:bg-[#16A34A]/15 whitespace-nowrap shrink-0 dark:border-[#4ADE80]/40 dark:bg-[#16A34A]/20 dark:text-[#86EFAC]"
              >
                <BookmarkCheck className="h-3.5 w-3.5" />
                Đã lưu câu
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSaveSentence}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1D4ED8] whitespace-nowrap shrink-0 dark:bg-[#2563EB] dark:hover:bg-[#3B82F6]"
              >
                <Bookmark className="h-3.5 w-3.5" />
                Lưu toàn câu
              </button>
            )}
          </div>
        </div>

        {/* Interactive Morpheme Ribbon (Always visible for instant clicking) */}
        <div className="mt-5 border-t border-[#E2E6EC] pt-4 dark:border-[#243044]">
          <div className="mb-2 text-xs font-medium text-[#525B6B] dark:text-[#94A3B8]">
            Nhấp vào từng hình vị để xem giải thích sâu và lưu kiến thức riêng lẻ:
          </div>
          <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
            {groupedSurfaceWords.map((group, gIdx) => (
              <div key={`${group.surfaceWord}-${gIdx}`} className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-1">
                  {group.morphemes.map((m) => {
                    const spec = getPosSpec(m.pos);
                    const colorCls = getColorClasses(spec);
                    const isActive = highlightedMorphemeIds.has(m.id);
                    const isSaved = savedMorphemeIds.has(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onSelectMorpheme(m)}
                        title={`${m.posLabelVi} (${m.posLabelEn}) — ${m.meaningVi}${isSaved ? ' · Đã có trong Lưu trữ' : ''}`}
                        className={`group relative flex flex-col items-center rounded-lg border px-2.5 py-1.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] ${colorCls} ${
                          isActive
                            ? 'ring-2 ring-[#1E3A8A] shadow-sm -translate-y-0.5 dark:ring-[#60A5FA]'
                            : isSaved
                              ? 'ring-1 ring-[#16A34A]/60 dark:ring-[#4ADE80]/60'
                              : 'hover:shadow-sm'
                        }`}
                      >
                        {isSaved && (
                          <span
                            aria-label="Đã lưu"
                            className="absolute -top-1.5 -right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#16A34A] text-white shadow-xs dark:bg-[#22C55E]"
                          >
                            <Check className="h-2.5 w-2.5 stroke-[3]" />
                          </span>
                        )}
                        <span className="font-korean text-lg font-semibold leading-tight text-[#111827] dark:text-[#F8FAFC]">
                          {m.text}
                        </span>
                        <span className="mt-0.5 font-mono text-[10px] font-semibold tracking-tight opacity-90">
                          {spec.shortCode}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <span className="text-center text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                  {group.surfaceWord}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Ambiguity or Confidence disclosure */}
      {result.ambiguities && result.ambiguities.length > 0 && (
        <div className="rounded-lg border border-[#64748B]/25 bg-[#F8F9FB] p-4 text-xs dark:border-[#334155] dark:bg-[#0F172A]">
          <div className="font-semibold text-[#111827] dark:text-[#F3F4F6]">
            Các cách hiểu có thể xảy ra (nội dung có tính mơ hồ)
          </div>
          <ul className="mt-2 space-y-1.5 text-[#374151] dark:text-[#CBD5E1]">
            {result.ambiguities.map((amb, idx) => (
              <li key={idx}>
                <strong className="font-medium">{amb.interpretationVi}</strong> — {amb.reasonVi}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Paragraph breakdown if input was a multi-sentence paragraph */}
      {result.paragraphSentences && result.paragraphSentences.length > 1 && (
        <div className="rounded-xl border border-[#E2E6EC] bg-[#FFFFFF] p-4 dark:border-[#243044] dark:bg-[#131A26]">
          <h3 className="text-sm font-semibold text-[#111827] dark:text-[#F3F4F6]">
            Các câu trong đoạn văn ({result.paragraphSentences.length} câu)
          </h3>
          <div className="mt-3 divide-y divide-[#E2E6EC] dark:divide-[#243044]">
            {result.paragraphSentences.map((ps, idx) => (
              <div key={idx} className="flex flex-wrap items-start justify-between gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="font-korean text-sm font-medium text-[#111827] dark:text-[#F3F4F6]">
                    {ps.original}
                  </div>
                  <div className="mt-0.5 text-xs text-[#525B6B] dark:text-[#94A3B8]">
                    {ps.translationVi}
                  </div>
                </div>
                {onAnalyzeParagraphSentence && (
                  <button
                    type="button"
                    onClick={() => onAnalyzeParagraphSentence(ps.original)}
                    className="rounded-md border border-[#E2E6EC] px-2.5 py-1 text-xs font-medium text-[#1E3A8A] hover:bg-[#F3F4F6] whitespace-nowrap shrink-0 dark:border-[#243044] dark:text-[#60A5FA] dark:hover:bg-[#1E293B]"
                  >
                    Phân tích câu này
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Collapsible Dual Color Legend */}
      <ColorLegend />

      {/* 4 View Switcher Tabs */}
      <div
        role="tablist"
        aria-label="Chế độ xem phân tích câu"
        className="flex flex-wrap items-center gap-1 rounded-lg bg-[#E9EDF2] p-1 dark:bg-[#131A26]"
      >
        {tabs.map((tab) => {
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(tab.id)}
              className={`rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#FFFFFF] text-[#111827] shadow-sm dark:bg-[#1E293B] dark:text-[#F3F4F6]'
                  : 'text-[#525B6B] hover:text-[#111827] dark:text-[#94A3B8] dark:hover:text-[#F3F4F6]'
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
            <div className="rounded-xl border border-[#E2E6EC] bg-[#FFFFFF] p-5 text-sm leading-relaxed text-[#374151] dark:border-[#243044] dark:bg-[#131A26] dark:text-[#CBD5E1]">
              <h3 className="mb-1.5 text-sm font-semibold text-[#111827] dark:text-[#F3F4F6]">
                Ghi chú ngôn ngữ học
              </h3>
              <p>{sentence.notesVi}</p>
            </div>
          )}

          {/* Full Parse Tree */}
          <ParseTreeViewer
            root={sentence.parseTree}
            selectedNodeId={selectedNodeId}
            selectedMorphemeId={selectedMorphemeId}
            onSelectNode={onSelectNode}
          />

          {/* Detected Vocabulary Highlights */}
          {result.vocabularyList.length > 0 && (
            <div>
              <h3 className="mb-3 text-sm font-semibold text-[#111827] dark:text-[#F3F4F6]">
                Từ vựng nổi bật trong câu
              </h3>
              <div className="grid gap-3 md:grid-cols-2">
                {result.vocabularyList.map((w) => {
                  const dup = findArchiveDuplicate(archive, {
                    category: 'vocabulary',
                    dictionaryForm: w.dictionaryForm,
                    korean: w.word,
                    meaningVi: w.meaningInContextVi || w.meaningVi,
                  });
                  return (
                    <div
                      key={w.id}
                      className="flex flex-col justify-between rounded-xl border border-[#E2E6EC] bg-[#FFFFFF] p-4 dark:border-[#243044] dark:bg-[#131A26]"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-baseline gap-2">
                              <span className="font-korean text-lg font-semibold text-[#111827] dark:text-[#F3F4F6]">
                                {w.dictionaryForm}
                              </span>
                              <span className="font-mono text-xs text-[#525B6B] dark:text-[#94A3B8]">
                                {w.romanization}
                              </span>
                            </div>
                            <div className="mt-0.5 text-xs text-[#525B6B] dark:text-[#94A3B8]">
                              {w.posLabelVi} · TOPIK {w.topikLevel}
                              {w.topic ? ` · ${w.topic}` : ''}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => speakKorean(w.dictionaryForm, 'normal')}
                            aria-label={`Nghe phát âm ${w.dictionaryForm}`}
                            className="rounded-md p-1.5 text-[#525B6B] hover:bg-[#F3F4F6] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
                          >
                            <Volume2 className="h-4 w-4" />
                          </button>
                        </div>
                        <p className="mt-2 text-sm font-medium text-[#111827] dark:text-[#E2E8F0]">
                          {w.meaningInContextVi || w.meaningVi}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[#525B6B] dark:text-[#94A3B8]">
                          {w.detailedExplanationVi}
                        </p>
                      </div>

                      <div className="mt-3 flex items-center justify-between border-t border-[#E2E6EC] pt-2.5 text-xs dark:border-[#243044]">
                        <span className="text-[#64748B] dark:text-[#94A3B8]">
                          {w.hanjaOrigin ? `Hán: ${w.hanjaOrigin}` : w.wordFormation || w.meaningEn}
                        </span>
                        {dup.state === 'exact' ? (
                          <button
                            type="button"
                            onClick={() => onOpenExistingArchive(dup.existing)}
                            className="font-medium text-[#15803D] hover:underline whitespace-nowrap shrink-0 dark:text-[#86EFAC]"
                          >
                            Đã lưu
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleSaveWord(w)}
                            className="font-medium text-[#1E3A8A] hover:underline whitespace-nowrap shrink-0 dark:text-[#60A5FA]"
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
        <div className="overflow-hidden rounded-xl border border-[#E2E6EC] bg-[#FFFFFF] dark:border-[#243044] dark:bg-[#131A26]">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2E6EC] bg-[#F8F9FB] text-xs font-semibold text-[#525B6B] dark:border-[#243044] dark:bg-[#0B0F17] dark:text-[#94A3B8]">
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
                      className={`cursor-pointer border-b border-[#E2E6EC] transition-colors last:border-b-0 dark:border-[#243044] ${
                        isActive
                          ? 'bg-[#1E3A8A]/5 dark:bg-[#60A5FA]/10'
                          : 'hover:bg-[#F8F9FB] dark:hover:bg-[#1C2536]'
                      }`}
                    >
                      <td className="px-4 py-3">
                        <span className="font-korean text-base font-semibold text-[#111827] dark:text-[#F3F4F6]">
                          {m.text}
                        </span>
                        {m.isContracted && (
                          <div className="mt-0.5 text-[11px] text-[#B45309] dark:text-[#FCD34D]">
                            Co rút từ {m.surfaceWord}
                          </div>
                        )}
                      </td>
                      <td className="font-korean px-4 py-3 text-[#374151] dark:text-[#CBD5E1]">
                        {m.baseForm}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2 text-xs">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-sm"
                            style={{ backgroundColor: spec.hex }}
                            aria-hidden="true"
                          />
                          <span className="font-mono text-[11px] font-semibold text-[#525B6B] dark:text-[#94A3B8]">
                            {spec.shortCode}
                          </span>
                          <span className="text-[#374151] dark:text-[#CBD5E1]">{m.posLabelVi}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-[#111827] dark:text-[#F3F4F6]">{m.meaningVi}</div>
                        <div className="text-xs text-[#525B6B] dark:text-[#94A3B8]">{m.functionVi}</div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectMorpheme(m);
                          }}
                          className="text-xs font-medium text-[#1E3A8A] hover:underline whitespace-nowrap dark:text-[#60A5FA]"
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

      {/* Sub-Tab 4: Grammar List */}
      {subTab === 'grammar' && (
        <div className="grid gap-4 md:grid-cols-2">
          {result.grammarList.length === 0 ? (
            <div className="col-span-full rounded-xl border border-[#E2E6EC] bg-[#FFFFFF] p-6 text-center text-sm text-[#525B6B] dark:border-[#243044] dark:bg-[#131A26] dark:text-[#94A3B8]">
              Không phát hiện mẫu ngữ pháp riêng biệt cho câu này.
            </div>
          ) : (
            result.grammarList.map((g) => {
              const dup = findArchiveDuplicate(archive, {
                category: 'grammar',
                dictionaryForm: g.pattern,
                korean: g.pattern,
                meaningVi: g.meaningVi,
              });
              return (
                <div
                  key={g.id}
                  className="flex flex-col justify-between rounded-xl border border-[#E2E6EC] bg-[#FFFFFF] p-5 dark:border-[#243044] dark:bg-[#131A26]"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs text-[#525B6B] dark:text-[#94A3B8]">
                          {g.name} · TOPIK {g.topikLevel}
                        </div>
                        <h4 className="font-korean mt-0.5 text-lg font-semibold text-[#111827] dark:text-[#F3F4F6]">
                          {g.pattern}
                        </h4>
                      </div>
                      {dup.state === 'exact' ? (
                        <button
                          type="button"
                          onClick={() => onOpenExistingArchive(dup.existing)}
                          className="text-xs font-medium text-[#15803D] hover:underline whitespace-nowrap shrink-0 dark:text-[#86EFAC]"
                        >
                          Đã lưu
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSaveGrammar(g)}
                          className="text-xs font-medium text-[#1E3A8A] hover:underline whitespace-nowrap shrink-0 dark:text-[#60A5FA]"
                        >
                          Lưu ngữ pháp
                        </button>
                      )}
                    </div>

                    <p className="mt-2 font-mono text-xs text-[#374151] dark:text-[#CBD5E1]">
                      {g.formula}
                    </p>
                    <p className="mt-2 text-sm font-medium text-[#111827] dark:text-[#F3F4F6]">
                      {g.meaningVi}
                    </p>
                    <p className="mt-0.5 text-xs text-[#525B6B] dark:text-[#94A3B8]">
                      EN: {g.meaningEn}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-[#374151] dark:text-[#CBD5E1]">
                      {g.usageVi}
                    </p>
                    <p className="mt-1.5 text-xs text-[#525B6B] dark:text-[#94A3B8]">
                      <strong>Kết hợp:</strong> {g.attachmentRulesVi}
                    </p>

                    {g.examples[0] && (
                      <div className="mt-3 rounded-lg bg-[#F8F9FB] px-3 py-2 text-xs dark:bg-[#0B0F17]">
                        <div className="font-korean font-medium text-[#111827] dark:text-[#F3F4F6]">
                          {g.examples[0].korean}
                        </div>
                        <div className="mt-0.5 text-[#525B6B] dark:text-[#94A3B8]">
                          {g.examples[0].vietnamese}
                        </div>
                      </div>
                    )}

                    {g.similarGrammar && g.similarGrammar.length > 0 && (
                      <div className="mt-3 border-t border-[#E2E6EC] pt-2.5 text-xs dark:border-[#243044]">
                        <span className="font-medium text-[#111827] dark:text-[#F3F4F6]">
                          Tương tự:{' '}
                        </span>
                        {g.similarGrammar.map((sim, idx) => (
                          <span key={idx} className="text-[#525B6B] dark:text-[#94A3B8]">
                            <strong className="font-korean font-medium text-[#374151] dark:text-[#CBD5E1]">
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
    </div>
  );
}
