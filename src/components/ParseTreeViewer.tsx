import { useMemo, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  BookOpenText,
  FileText,
  Paperclip,
  RotateCcw,
  Volume2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ArchiveItem,
  GrammarAnalysisItem,
  Morpheme,
  SaveModalDraft,
  SyntaxNode,
  WordAnalysisItem,
} from '../types/hangul';
import { findArchiveDuplicate } from '../utils/archiveMatch';
import {
  computeSentenceTreeLayout,
  getShortMeaning,
  isGrammaticalPos,
  MORPHEME_TOP_Y,
} from '../utils/treeLayout';
import { hasSpecialPronunciation, speakKorean } from '../utils/tts';

interface ParseTreeViewerProps {
  morphemes: Morpheme[];
  root: SyntaxNode;
  vocabularyList: WordAnalysisItem[];
  grammarList: GrammarAnalysisItem[];
  sentenceOriginal: string;
  sentenceTranslationVi: string;
  archive: ArchiveItem[];
  selectedNodeId: string | null;
  selectedMorphemeId: string | null;
  onSelectNode: (node: SyntaxNode) => void;
  onSelectMorpheme: (morpheme: Morpheme) => void;
  onClearSelection: () => void;
  onRequestSave: (draft: SaveModalDraft) => void;
  onOpenExistingArchive: (item: ArchiveItem) => void;
}

type DetailTab = 'definition' | 'examples' | 'related';

export function ParseTreeViewer({
  morphemes,
  root,
  vocabularyList,
  grammarList,
  sentenceOriginal,
  sentenceTranslationVi,
  archive,
  selectedNodeId,
  selectedMorphemeId,
  onSelectNode,
  onSelectMorpheme,
  onClearSelection,
  onRequestSave,
  onOpenExistingArchive,
}: ParseTreeViewerProps) {
  const [zoom, setZoom] = useState<number>(1);
  const [detailTab, setDetailTab] = useState<DetailTab>('definition');

  const layout = useMemo(
    () => computeSentenceTreeLayout(morphemes, root),
    [morphemes, root]
  );

  // Highlighted morphemes based on selected node or morpheme
  const highlightedMorphemeIds = useMemo(() => {
    const set = new Set<string>();
    if (selectedMorphemeId) set.add(selectedMorphemeId);
    if (selectedNodeId) {
      const search = (node: SyntaxNode) => {
        if (node.id === selectedNodeId) {
          node.morphemeIds.forEach((id) => set.add(id));
        }
        node.children?.forEach(search);
      };
      search(root);
    }
    return set;
  }, [selectedMorphemeId, selectedNodeId, root]);

  const activeMorpheme = useMemo(
    () => (selectedMorphemeId ? morphemes.find((m) => m.id === selectedMorphemeId) ?? null : null),
    [morphemes, selectedMorphemeId]
  );

  const activeNode = useMemo<SyntaxNode | null>(() => {
    if (!selectedNodeId) return null;
    const find = (node: SyntaxNode): SyntaxNode | null => {
      if (node.id === selectedNodeId) return node;
      if (node.children) {
        for (const ch of node.children) {
          const hit = find(ch);
          if (hit) return hit;
        }
      }
      return null;
    };
    return find(root);
  }, [root, selectedNodeId]);

  // Match related vocabulary or grammar entry for richer tabbed detail card
  const matchedWord = useMemo(() => {
    if (!activeMorpheme) return null;
    const base = activeMorpheme.baseForm || activeMorpheme.text;
    return (
      vocabularyList.find(
        (w) =>
          w.dictionaryForm === base ||
          w.word === activeMorpheme.surfaceWord ||
          w.word.includes(activeMorpheme.text)
      ) ?? null
    );
  }, [activeMorpheme, vocabularyList]);

  const matchedGrammar = useMemo(() => {
    if (!activeMorpheme) return null;
    const base = activeMorpheme.baseForm || activeMorpheme.text;
    return (
      grammarList.find(
        (g) =>
          g.pattern === base ||
          g.pattern.includes(activeMorpheme.text) ||
          base.includes(g.pattern.replace(/[-+()]/g, ''))
      ) ?? null
    );
  }, [activeMorpheme, grammarList]);

  const isGrammarMorpheme = Boolean(activeMorpheme && isGrammaticalPos(activeMorpheme.pos));

  const morphemeDup = useMemo(() => {
    if (!activeMorpheme) return { state: 'none' as const };
    return findArchiveDuplicate(archive, {
      category: isGrammarMorpheme ? 'grammar' : 'vocabulary',
      dictionaryForm: activeMorpheme.baseForm || activeMorpheme.text,
      korean: activeMorpheme.baseForm || activeMorpheme.text,
      meaningVi: activeMorpheme.meaningVi,
      examples: [{ korean: sentenceOriginal, vietnamese: sentenceTranslationVi }],
    });
  }, [activeMorpheme, archive, isGrammarMorpheme, sentenceOriginal, sentenceTranslationVi]);

  const handleSaveActiveMorpheme = () => {
    if (!activeMorpheme) return;
    const category = isGrammarMorpheme ? 'grammar' : 'vocabulary';
    onRequestSave({
      category,
      title: activeMorpheme.baseForm || activeMorpheme.text,
      korean: activeMorpheme.baseForm || activeMorpheme.text,
      dictionaryForm: activeMorpheme.baseForm || activeMorpheme.text,
      canonicalKey: activeMorpheme.baseForm || activeMorpheme.text,
      meaningVi: activeMorpheme.meaningVi,
      meaningEn: activeMorpheme.meaningEn,
      pronunciation: activeMorpheme.pronunciation,
      explanationVi: activeMorpheme.explanationVi,
      topikLevel: activeMorpheme.topikLevel || 1,
      topic: activeMorpheme.posLabelVi,
      examples:
        category === 'grammar' && matchedGrammar?.examples?.length
          ? matchedGrammar.examples
          : category === 'vocabulary' && matchedWord?.examples?.length
            ? matchedWord.examples
            : [{ korean: sentenceOriginal, vietnamese: sentenceTranslationVi }],
      wordSnapshot: category === 'vocabulary' ? (matchedWord ?? undefined) : undefined,
      grammarSnapshot: category === 'grammar' ? (matchedGrammar ?? undefined) : undefined,
    });
  };

  const hasSelection = Boolean(activeMorpheme || activeNode);

  return (
    <div className="overflow-hidden rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] shadow-[0_8px_28px_-12px_rgba(170,105,91,0.16)] dark:border-[#523E33] dark:bg-[#2E231D]">
      {/* Clean top toolbar with zoom only (Tree View only) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[#EBD8C3] px-5 py-3 dark:border-[#523E33]">
        <div>
          <h3 className="text-sm font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
            Sơ đồ phân tích cấu trúc câu
          </h3>
          <p className="text-xs font-medium text-[#735343] dark:text-[#D8BFA9]">
            Nhấn vào từng hình vị hoặc nhãn cụm bên dưới để xem định nghĩa, ví dụ và liên quan.
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.1).toFixed(2))))}
            aria-label="Thu nhỏ sơ đồ"
            className="flex h-7 w-7 items-center justify-center rounded-full border border-[#EBD8C3] bg-[#FFFFFF] text-[#735343] hover:bg-[#FEE8DD]/70 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#D8BFA9] dark:hover:bg-[#523E33]"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="w-10 text-center font-mono text-[11px] font-bold tabular-nums text-[#735343] dark:text-[#D8BFA9]">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.3, Number((z + 0.1).toFixed(2))))}
            aria-label="Phóng to sơ đồ"
            className="flex h-7 w-7 items-center justify-center rounded-full border border-[#EBD8C3] bg-[#FFFFFF] text-[#735343] hover:bg-[#FEE8DD]/70 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#D8BFA9] dark:hover:bg-[#523E33]"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            aria-label="Đặt lại tỷ lệ sơ đồ"
            className="flex h-7 w-7 items-center justify-center rounded-full border border-[#EBD8C3] bg-[#FFFFFF] text-[#735343] hover:bg-[#FEE8DD]/70 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#D8BFA9] dark:hover:bg-[#523E33]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable Curved Bottom-Up Tree Canvas */}
      <div className="tree-scroll overflow-x-auto px-4 pt-5 pb-4 text-center">
        <div
          className="relative mx-auto inline-block text-left align-top transition-all duration-150"
          style={{ width: layout.width, height: layout.height, zoom }}
        >
          {/* SVG Layer: curved bracket connectors & circular merge nodes */}
          <svg
            width={layout.width}
            height={layout.height}
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            className="pointer-events-none absolute inset-0"
            aria-hidden="true"
          >
            {layout.connectors.map((c) => (
              <path
                key={c.id}
                d={c.path}
                fill="none"
                stroke={c.stroke}
                strokeWidth="1.5"
                strokeLinecap="round"
                opacity="0.85"
              />
            ))}
            {layout.phraseBoxes.map((b) => (
              <g key={`dot-${b.node.id}`}>
                {b.dotVariant === 'orange_minus' ? (
                  <>
                    <circle cx={b.cx} cy={b.dotY} r="7.5" fill="#F97940" />
                    <line
                      x1={b.cx - 3.5}
                      y1={b.dotY}
                      x2={b.cx + 3.5}
                      y2={b.dotY}
                      stroke="#FFFFFF"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </>
                ) : (
                  <>
                    <circle cx={b.cx} cy={b.dotY} r="7.5" fill="#2E9E93" />
                    <circle cx={b.cx} cy={b.dotY} r="2.8" fill="#FFFFFF" />
                  </>
                )}
              </g>
            ))}
          </svg>

          {/* Top Row: Surface Words with crisp underline rule */}
          {layout.surfaceSpans.map((span) => (
            <div
              key={`surf-${span.surfaceIndex}-${span.surfaceWord}`}
              className="absolute top-1 flex flex-col items-center"
              style={{ left: span.x1, width: span.x2 - span.x1 }}
            >
              <span className="font-korean text-[18px] font-medium tracking-tight text-[#3E968D] whitespace-nowrap dark:text-[#77C9C5]">
                {span.surfaceWord}
              </span>
              <div className="mt-1.5 h-[1.5px] w-full rounded-full bg-[#C9C1B9] dark:bg-[#5E4A3E]" />
            </div>
          ))}

          {/* Second Row: Interactive Morpheme Columns */}
          {layout.columns.map((col) => {
            const m = col.morpheme;
            const isSelected = highlightedMorphemeIds.has(m.id);
            const isGram = isGrammaticalPos(m.pos);
            const shortMeaning = getShortMeaning(m.meaningVi);
            const isSaved = archive.some((item) => {
              const normBase = (m.baseForm || m.text).replace(/\s+/g, '').toLowerCase();
              const normDict = item.dictionaryForm.replace(/\s+/g, '').toLowerCase();
              const normKo = item.korean.replace(/\s+/g, '').toLowerCase();
              return normDict === normBase || normKo === normBase;
            });

            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onSelectMorpheme(m);
                  setDetailTab('definition');
                }}
                aria-pressed={selectedMorphemeId === m.id}
                title={`${m.text} (${m.posLabelVi}) — ${m.meaningVi}`}
                className={`group absolute flex flex-col items-center rounded-2xl px-1 py-1 text-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97940] ${
                  isSelected
                    ? 'bg-[#FFF0E6]/90 ring-1 ring-[#F97940]/45 dark:bg-[#4B3124]/80 dark:ring-[#FFB76D]/50'
                    : 'hover:bg-[#F9E5CC]/40 dark:hover:bg-[#3A2C24]/70'
                }`}
                style={{
                  left: col.x,
                  top: MORPHEME_TOP_Y - 6,
                  width: col.width,
                  height: 118,
                }}
              >
                <div className="relative flex items-center justify-center">
                  <span
                    className={`font-korean text-[22px] font-bold leading-tight transition-colors ${
                      selectedMorphemeId === m.id
                        ? 'text-[#F97940] dark:text-[#FFB76D]'
                        : 'text-[#2D241E] group-hover:text-[#B84A24] dark:text-[#FDF3E7] dark:group-hover:text-[#FFB76D]'
                    }`}
                  >
                    {m.text}
                  </span>
                  {isSaved && (
                    <span
                      aria-label="Đã lưu"
                      className="ml-1 inline-block h-2 w-2 rounded-full bg-[#7A8F41] dark:bg-[#B9D672]"
                    />
                  )}
                </div>

                <span
                  className={`mt-1 line-clamp-2 text-[11.5px] font-bold leading-snug ${
                    isGram
                      ? 'text-[#9B35C9] dark:text-[#D8A6FF]'
                      : 'text-[#EC8722] dark:text-[#FFC178]'
                  }`}
                >
                  {shortMeaning}
                </span>

                <span
                  className={`mt-0.5 line-clamp-2 text-[10.5px] leading-tight ${
                    selectedMorphemeId === m.id
                      ? 'font-extrabold text-[#4E3629] dark:text-[#FDF3E7]'
                      : 'font-medium text-[#8C7B70] dark:text-[#BEA694]'
                  }`}
                >
                  {m.posLabelVi}
                </span>
              </button>
            );
          })}

          {/* Bottom Row(s): Rounded Phrase Pills */}
          {layout.phraseBoxes.map((b) => {
            const isNodeSelected = selectedNodeId === b.node.id;
            return (
              <button
                key={`pill-${b.node.id}`}
                type="button"
                onClick={() => {
                  onSelectNode(b.node);
                  setDetailTab('definition');
                }}
                aria-pressed={isNodeSelected}
                title={`${b.node.labelVi}: ${b.node.koreanText}`}
                className={`absolute flex items-center justify-center rounded-lg px-2.5 text-[11.5px] font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97940] ${
                  isNodeSelected ? 'ring-2 ring-[#F97940] shadow-sm dark:ring-[#FFB76D]' : 'hover:brightness-95'
                }`}
                style={{
                  left: b.x,
                  top: b.y,
                  width: b.width,
                  height: b.height,
                  backgroundColor: b.pillBgLight,
                  color: b.pillTextLight,
                }}
              >
                <span className="truncate whitespace-nowrap">{b.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Embedded Mirinae-style Tabbed Detail Panel right under the tree */}
      {hasSelection && (
        <div
          role="region"
          aria-label="Chi tiết thành phần đã chọn"
          className="mx-4 mb-5 overflow-hidden rounded-2xl border border-[#E2ECEA] bg-[#FFFFFF] shadow-[0_8px_24px_-12px_rgba(46,158,147,0.18)] sm:mx-6 dark:border-[#523E33] dark:bg-[#261C17]"
        >
          <div className="p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                {activeMorpheme ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#6FA3F7] px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                        Lv. {activeMorpheme.topikLevel || 1}
                      </span>
                      <span className="font-korean text-xl font-extrabold text-[#2D241E] dark:text-[#FDF3E7]">
                        {activeMorpheme.baseForm || activeMorpheme.text}
                      </span>
                      <span
                        className={`text-sm font-bold ${
                          isGrammarMorpheme
                            ? 'text-[#9B35C9] dark:text-[#D8A6FF]'
                            : 'text-[#EC8722] dark:text-[#FFC178]'
                        }`}
                      >
                        {activeMorpheme.meaningVi}
                      </span>
                      <button
                        type="button"
                        onClick={() => speakKorean(activeMorpheme.baseForm || activeMorpheme.text, 'normal')}
                        aria-label={`Nghe phát âm ${activeMorpheme.baseForm || activeMorpheme.text}`}
                        className="rounded-full bg-[#F9E5CC]/60 p-1.5 text-[#5C412E] hover:bg-[#FEE8DD] hover:text-[#B84A24] dark:bg-[#3A2C24] dark:text-[#E8D4C2]"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="mt-1.5 text-xs font-medium text-[#735343] dark:text-[#D8BFA9]">
                      {activeMorpheme.posLabelVi} • {activeMorpheme.functionVi}
                    </p>
                  </>
                ) : activeNode ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#2E9E93] px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                        {activeNode.labelVi}
                      </span>
                      <span className="font-korean text-lg font-extrabold text-[#2D241E] dark:text-[#FDF3E7]">
                        {activeNode.koreanText}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs font-medium text-[#735343] dark:text-[#D8BFA9]">
                      {activeNode.meaningVi}
                    </p>
                  </>
                ) : null}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {activeMorpheme &&
                  (morphemeDup.state === 'exact' ? (
                    <button
                      type="button"
                      onClick={() => onOpenExistingArchive(morphemeDup.existing)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#9FAF64]/65 bg-[#B2D0B5]/35 px-3.5 py-1.5 text-xs font-bold text-[#315236] hover:bg-[#B2D0B5]/60 dark:border-[#B2D0B5]/50 dark:bg-[#9FAF64]/25 dark:text-[#D4E69E]"
                    >
                      <BookmarkCheck className="h-3.5 w-3.5" />
                      Đã có trong Lưu trữ
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleSaveActiveMorpheme}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#6FA3F7] bg-white px-3.5 py-1.5 text-xs font-bold text-[#2563EB] transition-colors hover:bg-[#EEF4FF] dark:border-[#7AB0FF] dark:bg-[#2E231D] dark:text-[#9FC6FF] dark:hover:bg-[#3A2C24]"
                    >
                      <Bookmark className="h-3.5 w-3.5" />
                      Thêm vào Luyện tập
                    </button>
                  ))}
                <button
                  type="button"
                  onClick={onClearSelection}
                  aria-label="Đóng bảng chi tiết"
                  className="rounded-full p-1 text-[#A83B28] hover:bg-[#FFCCCC]/45 dark:text-[#FFB3A8] dark:hover:bg-[#4A2926]"
                >
                  <X className="h-4 w-4 stroke-[2.5]" />
                </button>
              </div>
            </div>
          </div>

          {/* Embedded Tabs matching screenshot */}
          <div className="flex items-center gap-1 overflow-x-auto border-t border-[#E8F0EE] bg-[#F6FAFA] px-4 dark:border-[#433329] dark:bg-[#2E231D]">
            {(
              [
                { id: 'definition', label: 'Định nghĩa', icon: FileText },
                { id: 'examples', label: 'Các ví dụ', icon: BookOpenText },
                { id: 'related', label: 'Những khám phá liên quan', icon: Paperclip },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const isAct = detailTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDetailTab(t.id)}
                  className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-bold whitespace-nowrap transition-colors ${
                    isAct
                      ? 'border-[#2E9E93] text-[#248077] dark:border-[#77C9C5] dark:text-[#77C9C5]'
                      : 'border-transparent text-[#6B5A50] hover:text-[#2D241E] dark:text-[#C9B09A] dark:hover:text-[#FDF3E7]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="p-4 text-xs leading-relaxed text-[#5C412E] sm:p-5 dark:text-[#E8D4C2]">
            {detailTab === 'definition' && (
              <div className="space-y-2.5">
                {activeMorpheme ? (
                  <>
                    <p>{activeMorpheme.explanationVi}</p>
                    {!isGrammarMorpheme &&
                      hasSpecialPronunciation(
                        activeMorpheme.baseForm || activeMorpheme.text,
                        activeMorpheme.pronunciation
                      ) && (
                        <p className="font-korean rounded-xl bg-[#C8E4E8]/35 px-3 py-2 text-[#315462] dark:bg-[#6C909E]/20 dark:text-[#C8E4E8]">
                          <strong>Hướng dẫn phát âm:</strong> [{activeMorpheme.pronunciation}]
                        </p>
                      )}
                    {activeMorpheme.isContracted && activeMorpheme.contractionNote && (
                      <p className="rounded-xl bg-[#FFDB7B]/30 px-3 py-2 text-[#734A08] dark:bg-[#EAAF3E]/18 dark:text-[#FFE099]">
                        <strong>Lưu ý co rút hình thái:</strong> {activeMorpheme.contractionNote}
                      </p>
                    )}
                    {matchedGrammar?.attachmentRulesVi && (
                      <p>
                        <strong>Quy tắc kết hợp:</strong> {matchedGrammar.attachmentRulesVi}
                      </p>
                    )}
                  </>
                ) : activeNode ? (
                  <p>{activeNode.functionVi}</p>
                ) : null}
              </div>
            )}

            {detailTab === 'examples' && (
              <div className="space-y-2">
                {(() => {
                  const exList = matchedGrammar?.examples?.length
                    ? matchedGrammar.examples
                    : matchedWord?.examples?.length
                      ? matchedWord.examples
                      : [{ korean: sentenceOriginal, vietnamese: sentenceTranslationVi }];
                  return exList.map((ex, idx) => (
                    <div
                      key={idx}
                      className="flex items-start justify-between gap-2 rounded-xl bg-[#F9E5CC]/40 p-3 dark:bg-[#3A2C24]"
                    >
                      <div>
                        <p className="font-korean font-bold text-[#4E3629] dark:text-[#FDF3E7]">
                          {ex.korean}
                        </p>
                        <p className="mt-0.5 text-[#735343] dark:text-[#D8BFA9]">{ex.vietnamese}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => speakKorean(ex.korean, 'normal')}
                        aria-label={`Nghe ví dụ ${idx + 1}`}
                        className="rounded-full p-1 text-[#8C6B59] hover:bg-[#FEE8DD] hover:text-[#B84A24] dark:text-[#D8BFA9]"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ));
                })()}
              </div>
            )}

            {detailTab === 'related' && (
              <div className="space-y-2">
                {matchedGrammar?.similarGrammar && matchedGrammar.similarGrammar.length > 0 ? (
                  matchedGrammar.similarGrammar.map((sim, idx) => (
                    <div key={idx} className="rounded-xl bg-[#F9E5CC]/35 p-3 dark:bg-[#3A2C24]">
                      <div className="font-korean font-bold text-[#4E3629] dark:text-[#FDF3E7]">
                        {sim.pattern} — <span className="font-sans font-semibold">{sim.meaningVi}</span>
                      </div>
                      <p className="mt-0.5 text-[#735343] dark:text-[#D8BFA9]">{sim.differenceVi}</p>
                    </div>
                  ))
                ) : matchedWord ? (
                  <div className="space-y-1.5">
                    {matchedWord.wordFormation && (
                      <p>
                        <strong>Cấu tạo từ:</strong> <span className="font-korean">{matchedWord.wordFormation}</span>
                      </p>
                    )}
                    {matchedWord.hanjaOrigin && (
                      <p>
                        <strong>Nguồn gốc Hanja:</strong> <span className="font-korean">{matchedWord.hanjaOrigin}</span>
                      </p>
                    )}
                    {matchedWord.collocations && matchedWord.collocations.length > 0 && (
                      <p>
                        <strong>Cụm từ đi cùng:</strong>{' '}
                        <span className="font-korean">{matchedWord.collocations.join(' · ')}</span>
                      </p>
                    )}
                    {matchedWord.synonyms && matchedWord.synonyms.length > 0 && (
                      <p>
                        <strong>Đồng nghĩa:</strong>{' '}
                        <span className="font-korean">{matchedWord.synonyms.join(' · ')}</span>
                      </p>
                    )}
                    {!matchedWord.wordFormation &&
                      !matchedWord.hanjaOrigin &&
                      !(matchedWord.collocations?.length) &&
                      !(matchedWord.synonyms?.length) && (
                        <p className="text-[#8C6B59] dark:text-[#C9B09A]">
                          Chưa có thông tin mở rộng thêm cho thành phần này.
                        </p>
                      )}
                  </div>
                ) : (
                  <p className="text-[#8C6B59] dark:text-[#C9B09A]">
                    Thành phần gốc trong câu: <strong className="font-korean">{activeMorpheme?.surfaceWord || activeNode?.koreanText}</strong>. Hãy nhấn <strong>Phân tích</strong> riêng từ này nếu bạn muốn xem bảng chia động từ và từ đồng nghĩa chuyên sâu hơn.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
