import { useMemo, useState } from 'react';
import { BookmarkCheck, Layers, Sparkles } from 'lucide-react';
import {
  AnalysisResult,
  ArchiveItem,
  GrammarAnalysisItem,
  SaveModalDraft,
  WordAnalysisItem,
} from '../types/hangul';
import { findArchiveDuplicate } from '../utils/archiveMatch';
import { WordAnalyzerView } from './WordAnalyzerView';
import { GrammarAnalyzerView } from './GrammarAnalyzerView';

interface MultiItemAnalyzerViewProps {
  result: AnalysisResult;
  archive: ArchiveItem[];
  onRequestSave: (draft: SaveModalDraft) => void;
  onRequestBatchSave: (drafts: SaveModalDraft[]) => void;
  onOpenExistingArchive: (item: ArchiveItem) => void;
  onPracticeGrammar?: (item: ArchiveItem) => void;
  onReanalyzeDeep?: (text: string) => void;
}

type FilterGroup = 'all' | 'vocab' | 'grammar';

export function MultiItemAnalyzerView({
  result,
  archive,
  onRequestSave,
  onRequestBatchSave,
  onOpenExistingArchive,
  onPracticeGrammar,
  onReanalyzeDeep,
}: MultiItemAnalyzerViewProps) {
  const words = result.vocabularyList;
  const grammars = result.grammarList;

  const [group, setGroup] = useState<FilterGroup>('all');
  const [selectedKey, setSelectedKey] = useState<string>(() => {
    if (words[0]) return `word:${words[0].id}`;
    if (grammars[0]) return `grammar:${grammars[0].id}`;
    return '';
  });

  const unsavedDrafts = useMemo<SaveModalDraft[]>(() => {
    const drafts: SaveModalDraft[] = [];
    for (const w of words) {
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
          pronunciation: w.pronunciation || w.hangulReading,
          explanationVi: w.detailedExplanationVi,
          topikLevel: w.topikLevel || 1,
          topic: w.topic || 'Từ vựng',
          examples: w.examples,
          wordSnapshot: w,
        });
      }
    }
    for (const g of grammars) {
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
          explanationVi: `${g.usageVi}\n${g.attachmentRulesVi}`,
          topikLevel: g.topikLevel || 1,
          topic: g.topic || 'Ngữ pháp',
          examples: g.examples,
          grammarSnapshot: g,
        });
      }
    }
    return drafts;
  }, [archive, words, grammars]);

  const activeWord: WordAnalysisItem | null = useMemo(() => {
    if (!selectedKey.startsWith('word:')) return null;
    const id = selectedKey.slice(5);
    return words.find((w) => w.id === id) ?? null;
  }, [selectedKey, words]);

  const activeGrammar: GrammarAnalysisItem | null = useMemo(() => {
    if (!selectedKey.startsWith('grammar:')) return null;
    const id = selectedKey.slice(8);
    return grammars.find((g) => g.id === id) ?? null;
  }, [selectedKey, grammars]);

  const showWords = group === 'all' || group === 'vocab';
  const showGrammars = group === 'all' || group === 'grammar';

  const syntheticWordResult: AnalysisResult | null = activeWord
    ? {
        id: `multi-w-${activeWord.id}`,
        inputRaw: activeWord.dictionaryForm,
        detectedLanguage: 'Korean',
        contentType: 'word',
        contentTypeLabelVi: 'Từ vựng (Word)',
        confidence: 'high',
        wordDetail: activeWord,
        vocabularyList: [],
        grammarList: [],
        analyzedAt: result.analyzedAt,
      }
    : null;

  const syntheticGrammarResult: AnalysisResult | null = activeGrammar
    ? {
        id: `multi-g-${activeGrammar.id}`,
        inputRaw: activeGrammar.pattern,
        detectedLanguage: 'Korean',
        contentType: 'grammar',
        contentTypeLabelVi: 'Ngữ pháp (Grammar)',
        confidence: 'high',
        grammarDetail: activeGrammar,
        vocabularyList: [],
        grammarList: [],
        analyzedAt: result.analyzedAt,
      }
    : null;

  return (
    <div className="space-y-5">
      <div className="rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-5 shadow-[0_8px_28px_-12px_rgba(170,105,91,0.16)] sm:p-6 dark:border-[#523E33] dark:bg-[#2E231D]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FEE8DD] px-3 py-0.5 text-xs font-extrabold text-[#B84A24] dark:bg-[#3A2C24] dark:text-[#FFB76D]">
              <Sparkles className="h-3.5 w-3.5" />
              {result.contentTypeLabelVi || 'Phân tích nhiều mục'}
            </div>
            <h2 className="mt-2 text-lg font-extrabold text-[#4E3629] sm:text-xl dark:text-[#FDF3E7]">
              Đã phân tích {words.length} từ vựng &amp; {grammars.length} ngữ pháp
            </h2>
            <p className="mt-0.5 text-xs font-medium text-[#735343] dark:text-[#D8BFA9]">
              Nhấn vào từng thẻ bên dưới để xem giải thích chi tiết, phát âm và lưu hoặc cập nhật vào Kho lưu trữ.
            </p>
          </div>

          {unsavedDrafts.length > 0 && (
            <button
              type="button"
              onClick={() => onRequestBatchSave(unsavedDrafts)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#DD5A28] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#C74B1C] whitespace-nowrap dark:bg-[#FFB76D] dark:text-[#2E1E14]"
            >
              <Layers className="h-3.5 w-3.5" />
              Lưu nhanh tất cả ({unsavedDrafts.length})
            </button>
          )}
        </div>

        {/* Filter pills */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'all', label: `Tất cả (${words.length + grammars.length})` },
              { id: 'vocab', label: `Từ vựng (${words.length})` },
              { id: 'grammar', label: `Ngữ pháp (${grammars.length})` },
            ] as const
          ).map((t) => {
            const active = group === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setGroup(t.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  active
                    ? 'bg-[#4E3629] text-[#FFFDF9] dark:bg-[#FFB76D] dark:text-[#2E1E14]'
                    : 'border border-[#EBD8C3] bg-[#FFFBF5] text-[#6B4F3E] hover:bg-[#FEE8DD]/60 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#E8D4C2]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Grouped clickable item chips */}
        <div className="mt-4 space-y-4">
          {showWords && words.length > 0 && (
            <div>
              <div className="mb-2 text-xs font-extrabold text-[#2D4F5C] dark:text-[#C8E4E8]">
                Từ vựng ({words.length})
              </div>
              <div className="flex flex-wrap gap-2">
                {words.map((w) => {
                  const key = `word:${w.id}`;
                  const active = selectedKey === key;
                  const saved =
                    findArchiveDuplicate(archive, {
                      category: 'vocabulary',
                      dictionaryForm: w.dictionaryForm,
                      korean: w.word,
                      meaningVi: w.meaningInContextVi || w.meaningVi,
                    }).state === 'exact';
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedKey(key)}
                      className={`inline-flex items-center gap-2 rounded-2xl border px-3.5 py-2 text-left transition-all ${
                        active
                          ? 'border-[#6C909E] bg-[#C8E4E8]/60 text-[#1F3F4C] shadow-xs ring-2 ring-[#6C909E]/30 dark:border-[#ADCCD1] dark:bg-[#6C909E]/35 dark:text-[#E8F6F8]'
                          : 'border-[#EBD8C3] bg-[#FFFBF5] text-[#4E3629] hover:border-[#ADCCD1] hover:bg-[#C8E4E8]/25 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#FDF3E7]'
                      }`}
                    >
                      <span className="font-korean text-sm font-bold">{w.dictionaryForm}</span>
                      <span className="max-w-[140px] truncate text-[11px] font-medium opacity-80">
                        {w.meaningInContextVi || w.meaningVi}
                      </span>
                      {saved && (
                        <BookmarkCheck
                          className="h-3.5 w-3.5 shrink-0 text-[#5F7334] dark:text-[#B9D672]"
                          aria-label="Đã lưu"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {showGrammars && grammars.length > 0 && (
            <div>
              <div className="mb-2 text-xs font-extrabold text-[#B84A24] dark:text-[#FFB76D]">
                Ngữ pháp ({grammars.length})
              </div>
              <div className="flex flex-wrap gap-2">
                {grammars.map((g) => {
                  const key = `grammar:${g.id}`;
                  const active = selectedKey === key;
                  const saved =
                    findArchiveDuplicate(archive, {
                      category: 'grammar',
                      dictionaryForm: g.pattern,
                      korean: g.pattern,
                      meaningVi: g.meaningVi,
                    }).state === 'exact';
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedKey(key)}
                      className={`inline-flex items-center gap-2 rounded-2xl border px-3.5 py-2 text-left transition-all ${
                        active
                          ? 'border-[#F97940] bg-[#FEE8DD] text-[#9E3916] shadow-xs ring-2 ring-[#F97940]/30 dark:border-[#FFB76D] dark:bg-[#523E33] dark:text-[#FFD6A5]'
                          : 'border-[#EBD8C3] bg-[#FFFBF5] text-[#4E3629] hover:border-[#FBC9AE] hover:bg-[#FEE8DD]/45 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#FDF3E7]'
                      }`}
                    >
                      <span className="font-korean text-sm font-bold">{g.pattern}</span>
                      <span className="max-w-[140px] truncate text-[11px] font-medium opacity-80">
                        {g.meaningVi}
                      </span>
                      {saved && (
                        <BookmarkCheck
                          className="h-3.5 w-3.5 shrink-0 text-[#5F7334] dark:text-[#B9D672]"
                          aria-label="Đã lưu"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Expanded Rich Detail View for the currently selected item */}
      {syntheticWordResult && (
        <WordAnalyzerView
          result={syntheticWordResult}
          archive={archive}
          onRequestSave={onRequestSave}
          onOpenExistingArchive={onOpenExistingArchive}
          onReanalyzeDeep={onReanalyzeDeep}
        />
      )}
      {syntheticGrammarResult && (
        <GrammarAnalyzerView
          result={syntheticGrammarResult}
          archive={archive}
          onRequestSave={onRequestSave}
          onOpenExistingArchive={onOpenExistingArchive}
          onPracticeGrammar={onPracticeGrammar}
          onReanalyzeDeep={onReanalyzeDeep}
        />
      )}
    </div>
  );
}
