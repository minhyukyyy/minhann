import { Bookmark, BookmarkCheck, Volume2, X } from 'lucide-react';
import { ArchiveItem, Morpheme, SaveModalDraft, SyntaxNode } from '../types/hangul';
import { findArchiveDuplicate } from '../utils/archiveMatch';
import { getColorClasses, getPosSpec, getSyntaxSpec } from '../utils/colorSystem';
import { speakKorean } from '../utils/tts';

interface InspectorDrawerProps {
  morpheme: Morpheme | null;
  syntaxNode: SyntaxNode | null;
  sentenceContext?: { original: string; translationVi: string };
  archive: ArchiveItem[];
  onClose: () => void;
  onRequestSave: (draft: SaveModalDraft) => void;
  onOpenExistingArchive: (item: ArchiveItem) => void;
}

export function InspectorDrawer({
  morpheme,
  syntaxNode,
  sentenceContext,
  archive,
  onClose,
  onRequestSave,
  onOpenExistingArchive,
}: InspectorDrawerProps) {
  if (!morpheme && !syntaxNode) return null;

  const isGrammarMorpheme =
    morpheme && (morpheme.pos === 'particle' || morpheme.pos === 'ending' || morpheme.pos === 'affix');

  const morphemeDup = morpheme
    ? findArchiveDuplicate(archive, {
        category: isGrammarMorpheme ? 'grammar' : 'vocabulary',
        dictionaryForm: morpheme.baseForm || morpheme.text,
        korean: morpheme.baseForm || morpheme.text,
        meaningVi: morpheme.meaningVi,
        examples: sentenceContext
          ? [{ korean: sentenceContext.original, vietnamese: sentenceContext.translationVi }]
          : [],
      })
    : { state: 'none' as const };

  const handleSaveMorpheme = () => {
    if (!morpheme) return;
    const category = isGrammarMorpheme ? 'grammar' : 'vocabulary';
    onRequestSave({
      category,
      title: morpheme.baseForm || morpheme.text,
      korean: morpheme.baseForm || morpheme.text,
      dictionaryForm: morpheme.baseForm || morpheme.text,
      canonicalKey: morpheme.baseForm || morpheme.text,
      meaningVi: morpheme.meaningVi,
      meaningEn: morpheme.meaningEn,
      romanization: morpheme.romanization,
      pronunciation: morpheme.pronunciation,
      explanationVi: morpheme.explanationVi,
      topikLevel: morpheme.topikLevel || 1,
      topic: morpheme.posLabelVi,
      examples: sentenceContext
        ? [{ korean: sentenceContext.original, vietnamese: sentenceContext.translationVi }]
        : [],
    });
  };

  return (
    <aside
      aria-label="Bảng giải thích chi tiết thành phần"
      className="fixed right-4 bottom-4 z-40 w-[calc(100vw-2rem)] max-w-sm rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] p-5 shadow-xl dark:border-[#334155] dark:bg-[#131A26]"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          {morpheme ? (
            <>
              <span
                className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${getColorClasses(
                  getPosSpec(morpheme.pos)
                )}`}
              >
                {getPosSpec(morpheme.pos).shortCode} · {morpheme.posLabelVi}
              </span>
              <div className="mt-2 flex items-center gap-2">
                <h3 className="font-korean text-2xl font-bold text-[#111827] dark:text-[#F3F4F6]">
                  {morpheme.text}
                </h3>
                <button
                  type="button"
                  onClick={() => speakKorean(morpheme.baseForm || morpheme.text, 'normal')}
                  aria-label={`Nghe phát âm ${morpheme.baseForm || morpheme.text}`}
                  className="rounded-md p-1.5 text-[#525B6B] hover:bg-[#F3F4F6] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
                >
                  <Volume2 className="h-4 w-4" />
                </button>
              </div>
            </>
          ) : syntaxNode ? (
            <>
              <span
                className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${getColorClasses(
                  getSyntaxSpec(syntaxNode.role)
                )}`}
              >
                {getSyntaxSpec(syntaxNode.role).shortCode} · {syntaxNode.labelVi}
              </span>
              <h3 className="font-korean mt-2 text-xl font-bold text-[#111827] dark:text-[#F3F4F6]">
                {syntaxNode.koreanText}
              </h3>
            </>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng bảng giải thích"
          className="rounded-lg p-1 text-[#525B6B] hover:bg-[#F3F4F6] hover:text-[#111827] dark:text-[#94A3B8] dark:hover:bg-[#1E293B] dark:hover:text-[#F3F4F6]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {morpheme && (
        <div className="mt-3 space-y-2.5 text-sm">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#525B6B] dark:text-[#94A3B8]">
            <span>
              Dạng gốc:{' '}
              <strong className="font-korean font-semibold text-[#111827] dark:text-[#F3F4F6]">
                {morpheme.baseForm}
              </strong>
            </span>
            {morpheme.romanization && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{morpheme.romanization}</span>
              </>
            )}
            {morpheme.topikLevel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">TOPIK {morpheme.topikLevel}</span>
              </>
            )}
          </div>

          <div>
            <div className="text-xs font-semibold text-[#111827] dark:text-[#F3F4F6]">
              Nghĩa &amp; Chức năng
            </div>
            <p className="mt-0.5 font-medium text-[#111827] dark:text-[#E2E8F0]">
              {morpheme.meaningVi}
            </p>
            <p className="mt-0.5 text-xs text-[#525B6B] dark:text-[#94A3B8]">
              {morpheme.functionVi}
            </p>
          </div>

          <div>
            <div className="text-xs font-semibold text-[#111827] dark:text-[#F3F4F6]">
              Giải thích chi tiết
            </div>
            <p className="mt-0.5 text-xs leading-relaxed text-[#374151] dark:text-[#CBD5E1]">
              {morpheme.explanationVi}
            </p>
          </div>

          {morpheme.isContracted && morpheme.contractionNote && (
            <div className="rounded-lg border border-[#D97706]/30 bg-[#D97706]/5 px-3 py-2 text-xs text-[#92400E] dark:border-[#FBBF24]/30 dark:bg-[#D97706]/15 dark:text-[#FDE68A]">
              <strong>Lưu ý co rút hình thái:</strong> {morpheme.contractionNote}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[#E2E6EC] pt-3 dark:border-[#243044]">
            {morphemeDup.state === 'exact' ? (
              <div className="flex w-full items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#15803D] dark:text-[#86EFAC]">
                  <BookmarkCheck className="h-3.5 w-3.5" />
                  Đã có trong Lưu trữ
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenExistingArchive(morphemeDup.existing)}
                    className="rounded-md border border-[#E2E6EC] px-2.5 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#F3F4F6] dark:border-[#243044] dark:text-[#CBD5E1]"
                  >
                    Xem mục đã lưu
                  </button>
                  {morphemeDup.hasNewExample && (
                    <button
                      type="button"
                      onClick={handleSaveMorpheme}
                      className="rounded-md bg-[#1E3A8A] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#1D4ED8]"
                    >
                      Thêm ví dụ
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleSaveMorpheme}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1D4ED8] dark:bg-[#2563EB] dark:hover:bg-[#3B82F6]"
              >
                <Bookmark className="h-3.5 w-3.5" />
                {isGrammarMorpheme ? 'Lưu cấu trúc này' : 'Lưu từ vựng này'}
              </button>
            )}
          </div>
        </div>
      )}

      {!morpheme && syntaxNode && (
        <div className="mt-3 space-y-2.5 text-sm">
          <div className="text-xs text-[#525B6B] dark:text-[#94A3B8]">
            {syntaxNode.labelEn}
          </div>
          <div>
            <div className="text-xs font-semibold text-[#111827] dark:text-[#F3F4F6]">
              Ý nghĩa cụm từ
            </div>
            <p className="mt-0.5 text-[#111827] dark:text-[#E2E8F0]">{syntaxNode.meaningVi}</p>
          </div>
          <div>
            <div className="text-xs font-semibold text-[#111827] dark:text-[#F3F4F6]">
              Vai trò trong cây cú pháp
            </div>
            <p className="mt-0.5 text-xs leading-relaxed text-[#374151] dark:text-[#CBD5E1]">
              {syntaxNode.functionVi}
            </p>
          </div>
        </div>
      )}
    </aside>
  );
}
