import { Bookmark, BookmarkCheck, Volume2, X } from 'lucide-react';
import { ArchiveItem, Morpheme, SaveModalDraft, SyntaxNode } from '../types/hangul';
import { findArchiveDuplicate } from '../utils/archiveMatch';
import { getColorClasses, getPosSpec, getSyntaxSpec } from '../utils/colorSystem';
import { hasSpecialPronunciation, speakKorean } from '../utils/tts';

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
      className="fixed right-4 bottom-4 z-40 w-[calc(100vw-2rem)] max-w-sm rounded-3xl border border-[#EABD86] bg-[#FFFDF9] p-5 shadow-[0_14px_38px_-12px_rgba(78,54,41,0.28)] dark:border-[#6B5142] dark:bg-[#2E231D]"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          {morpheme ? (
            <>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold ${getColorClasses(
                  getPosSpec(morpheme.pos)
                )}`}
              >
                {getPosSpec(morpheme.pos).shortCode} · {morpheme.posLabelVi}
              </span>
              <div className="mt-2 flex items-center gap-2">
                <h3 className="font-korean text-2xl font-bold text-[#4E3629] dark:text-[#FDF3E7]">
                  {morpheme.text}
                </h3>
                <button
                  type="button"
                  onClick={() => speakKorean(morpheme.baseForm || morpheme.text, 'normal')}
                  aria-label={`Nghe phát âm ${morpheme.baseForm || morpheme.text}`}
                  className="rounded-full bg-[#F9E5CC]/60 p-1.5 text-[#5C412E] hover:bg-[#FEE8DD] hover:text-[#B84A24] dark:bg-[#3A2C24] dark:text-[#D8BFA9] dark:hover:bg-[#523E33]"
                >
                  <Volume2 className="h-4 w-4" />
                </button>
              </div>
            </>
          ) : syntaxNode ? (
            <>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold ${getColorClasses(
                  getSyntaxSpec(syntaxNode.role)
                )}`}
              >
                {getSyntaxSpec(syntaxNode.role).shortCode} · {syntaxNode.labelVi}
              </span>
              <h3 className="font-korean mt-2 text-xl font-bold text-[#4E3629] dark:text-[#FDF3E7]">
                {syntaxNode.koreanText}
              </h3>
            </>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng bảng giải thích"
          className="rounded-full p-1.5 text-[#8C6B59] hover:bg-[#FEE8DD]/70 hover:text-[#4E3629] dark:text-[#C9B09A] dark:hover:bg-[#3A2C24] dark:hover:text-[#FDF3E7]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {morpheme && (
        <div className="mt-3 space-y-2.5 text-sm">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#735343] dark:text-[#D8BFA9]">
            <span>
              Dạng gốc:{' '}
              <strong className="font-korean font-bold text-[#4E3629] dark:text-[#FDF3E7]">
                {morpheme.baseForm}
              </strong>
            </span>
            {!isGrammarMorpheme &&
              hasSpecialPronunciation(morpheme.baseForm || morpheme.text, morpheme.pronunciation) && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-korean font-semibold">
                    Hướng dẫn phát âm: [{morpheme.pronunciation}]
                  </span>
                </>
              )}
            {morpheme.topikLevel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums font-semibold">TOPIK {morpheme.topikLevel}</span>
              </>
            )}
          </div>

          <div>
            <div className="text-xs font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
              Nghĩa &amp; Chức năng
            </div>
            <p className="mt-0.5 font-bold text-[#4E3629] dark:text-[#F6E9DC]">
              {morpheme.meaningVi}
            </p>
            <p className="mt-0.5 text-xs text-[#735343] dark:text-[#D8BFA9]">
              {morpheme.functionVi}
            </p>
          </div>

          <div>
            <div className="text-xs font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
              Giải thích chi tiết
            </div>
            <p className="mt-0.5 text-xs leading-relaxed text-[#6B4F3E] dark:text-[#E8D4C2]">
              {morpheme.explanationVi}
            </p>
          </div>

          {morpheme.isContracted && morpheme.contractionNote && (
            <div className="rounded-2xl border border-[#EAAF3E]/45 bg-[#FFDB7B]/30 px-3.5 py-2.5 text-xs text-[#734A08] dark:border-[#FFDB7B]/40 dark:bg-[#EAAF3E]/18 dark:text-[#FFE099]">
              <strong>Lưu ý co rút hình thái:</strong> {morpheme.contractionNote}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-dashed border-[#EBD8C3] pt-3 dark:border-[#523E33]">
            {morphemeDup.state === 'exact' ? (
              <div className="flex w-full items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#43561C] dark:text-[#D4E69E]">
                  <BookmarkCheck className="h-3.5 w-3.5" />
                  Đã có trong Lưu trữ
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenExistingArchive(morphemeDup.existing)}
                    className="rounded-full border border-[#EBD8C3] bg-[#FFFFFF] px-3 py-1.5 text-xs font-bold text-[#5C412E] hover:bg-[#F9E5CC]/60 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#E8D4C2]"
                  >
                    Xem mục
                  </button>
                  {morphemeDup.hasNewExample && (
                    <button
                      type="button"
                      onClick={handleSaveMorpheme}
                      className="rounded-full bg-[#DD5A28] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#C74B1C] dark:bg-[#FFB76D] dark:text-[#2E1E14]"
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
                className="inline-flex items-center gap-1.5 rounded-full bg-[#DD5A28] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#C74B1C] dark:bg-[#FFB76D] dark:text-[#2E1E14] dark:hover:bg-[#FFC785]"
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
          <div className="text-xs font-semibold text-[#8C6B59] dark:text-[#C9B09A]">
            {syntaxNode.labelEn}
          </div>
          <div>
            <div className="text-xs font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
              Ý nghĩa cụm từ
            </div>
            <p className="mt-0.5 font-semibold text-[#4E3629] dark:text-[#F6E9DC]">
              {syntaxNode.meaningVi}
            </p>
          </div>
          <div>
            <div className="text-xs font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
              Vai trò trong cây cú pháp
            </div>
            <p className="mt-0.5 text-xs leading-relaxed text-[#6B4F3E] dark:text-[#E8D4C2]">
              {syntaxNode.functionVi}
            </p>
          </div>
        </div>
      )}
    </aside>
  );
}
