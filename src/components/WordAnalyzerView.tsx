import { Bookmark, BookmarkCheck, Volume2 } from 'lucide-react';
import { AnalysisResult, ArchiveItem, SaveModalDraft } from '../types/hangul';
import { findArchiveDuplicate } from '../utils/archiveMatch';
import { getColorClasses, getPosSpec } from '../utils/colorSystem';
import { speakKorean } from '../utils/tts';

interface WordAnalyzerViewProps {
  result: AnalysisResult;
  archive: ArchiveItem[];
  onRequestSave: (draft: SaveModalDraft) => void;
  onOpenExistingArchive: (item: ArchiveItem) => void;
}

export function WordAnalyzerView({
  result,
  archive,
  onRequestSave,
  onOpenExistingArchive,
}: WordAnalyzerViewProps) {
  const w = result.wordDetail!;
  const posSpec = getPosSpec(w.pos);
  const category =
    result.contentType === 'idiom' ||
    result.contentType === 'phrase' ||
    result.contentType === 'proverb' ||
    result.contentType === 'slang'
      ? 'phrase'
      : 'vocabulary';

  const dup = findArchiveDuplicate(archive, {
    category,
    dictionaryForm: w.dictionaryForm,
    korean: w.word,
    meaningVi: w.meaningVi,
    examples: w.examples,
  });

  const handleSave = () => {
    onRequestSave({
      category,
      title: w.dictionaryForm,
      korean: w.dictionaryForm,
      dictionaryForm: w.dictionaryForm,
      canonicalKey: w.dictionaryForm,
      meaningVi: w.meaningVi,
      meaningEn: w.meaningEn,
      romanization: w.romanization,
      pronunciation: w.pronunciation || w.hangulReading,
      explanationVi: w.detailedExplanationVi,
      topikLevel: w.topikLevel || 1,
      topic: w.topic || 'Từ vựng',
      examples: w.examples,
      wordSnapshot: w,
    });
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[#E2E6EC] bg-[#FFFFFF] p-6 dark:border-[#243044] dark:bg-[#131A26]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#525B6B] dark:text-[#94A3B8]">
              <span className="font-medium text-[#1E3A8A] dark:text-[#60A5FA]">
                {result.contentTypeLabelVi}
              </span>
              <span aria-hidden="true">·</span>
              <span className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold ${getColorClasses(posSpec)}`}>
                {posSpec.shortCode} · {w.posLabelVi}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">TOPIK {w.topikLevel}</span>
              {w.topic && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{w.topic}</span>
                </>
              )}
            </div>

            <h2 className="font-korean mt-3 text-4xl font-bold text-[#111827] dark:text-[#F3F4F6]">
              {w.dictionaryForm}
            </h2>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-[#525B6B] dark:text-[#94A3B8]">
              <span>{w.romanization}</span>
              {w.ipa && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>IPA: {w.ipa}</span>
                </>
              )}
              {w.hangulReading && w.hangulReading !== w.dictionaryForm && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-korean">Đọc: [{w.hangulReading}]</span>
                </>
              )}
            </div>

            <p className="mt-3 text-xl font-semibold text-[#111827] dark:text-[#F3F4F6]">
              {w.meaningVi}
            </p>
            <p className="text-sm text-[#525B6B] dark:text-[#94A3B8]">{w.meaningEn}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => speakKorean(w.dictionaryForm, 'normal')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E6EC] px-3 py-2 text-xs font-medium text-[#374151] hover:bg-[#F3F4F6] whitespace-nowrap dark:border-[#243044] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B]"
            >
              <Volume2 className="h-3.5 w-3.5" />
              Nghe
            </button>
            <button
              type="button"
              onClick={() => speakKorean(w.dictionaryForm, 'slow')}
              className="rounded-lg border border-[#E2E6EC] px-3 py-2 text-xs font-medium text-[#374151] hover:bg-[#F3F4F6] whitespace-nowrap dark:border-[#243044] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B]"
            >
              Chậm
            </button>
            {dup.state === 'exact' ? (
              <button
                type="button"
                onClick={() => onOpenExistingArchive(dup.existing)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#16A34A]/35 bg-[#16A34A]/10 px-4 py-2 text-xs font-medium text-[#15803D] whitespace-nowrap dark:border-[#4ADE80]/40 dark:bg-[#16A34A]/20 dark:text-[#86EFAC]"
              >
                <BookmarkCheck className="h-3.5 w-3.5" />
                Đã lưu
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] px-4 py-2 text-xs font-medium text-white hover:bg-[#1D4ED8] whitespace-nowrap dark:bg-[#2563EB] dark:hover:bg-[#3B82F6]"
              >
                <Bookmark className="h-3.5 w-3.5" />
                Lưu vào Lưu trữ
              </button>
            )}
          </div>
        </div>

        <div className="mt-5 grid gap-5 border-t border-[#E2E6EC] pt-5 md:grid-cols-2 dark:border-[#243044]">
          <div>
            <h3 className="text-xs font-semibold text-[#111827] dark:text-[#F3F4F6]">
              Giải thích chuyên sâu
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#374151] dark:text-[#CBD5E1]">
              {w.detailedExplanationVi}
            </p>
          </div>
          <div className="space-y-3 text-sm">
            {w.wordFormation && (
              <div>
                <h3 className="text-xs font-semibold text-[#111827] dark:text-[#F3F4F6]">
                  Cấu tạo từ
                </h3>
                <p className="font-korean mt-1 text-[#374151] dark:text-[#CBD5E1]">
                  {w.wordFormation}
                </p>
              </div>
            )}
            {w.hanjaOrigin && (
              <div>
                <h3 className="text-xs font-semibold text-[#111827] dark:text-[#F3F4F6]">
                  Nguồn gốc Hanja
                </h3>
                <p className="font-korean mt-1 text-[#374151] dark:text-[#CBD5E1]">
                  {w.hanjaOrigin}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Conjugations & Honorifics */}
      {((w.conjugations?.length ?? 0) + (w.honorificForms?.length ?? 0)) > 0 && (
        <div className="overflow-hidden rounded-xl border border-[#E2E6EC] bg-[#FFFFFF] dark:border-[#243044] dark:bg-[#131A26]">
          <div className="border-b border-[#E2E6EC] px-5 py-3 text-sm font-semibold text-[#111827] dark:border-[#243044] dark:text-[#F3F4F6]">
            Các dạng biến đổi &amp; cách chia phổ biến
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2E6EC] bg-[#F8F9FB] text-xs font-semibold text-[#525B6B] dark:border-[#243044] dark:bg-[#0B0F17] dark:text-[#94A3B8]">
                  <th className="px-5 py-2.5">Dạng chia</th>
                  <th className="px-5 py-2.5">Tiếng Hàn</th>
                  <th className="px-5 py-2.5">Cách sử dụng</th>
                </tr>
              </thead>
              <tbody>
                {[...(w.conjugations ?? []), ...(w.honorificForms ?? [])].map((c, idx) => (
                  <tr
                    key={idx}
                    className="border-b border-[#E2E6EC] last:border-b-0 dark:border-[#243044]"
                  >
                    <td className="px-5 py-2.5 font-medium text-[#111827] dark:text-[#F3F4F6]">
                      {c.formName}
                      {c.isHonorific ? ' (Kính ngữ)' : ''}
                    </td>
                    <td className="font-korean px-5 py-2.5 font-semibold text-[#1E3A8A] dark:text-[#60A5FA]">
                      <button
                        type="button"
                        onClick={() => speakKorean(c.korean, 'normal')}
                        className="inline-flex items-center gap-1.5 hover:underline"
                      >
                        {c.korean}
                        <Volume2 className="h-3.5 w-3.5 opacity-60" />
                      </button>
                    </td>
                    <td className="px-5 py-2.5 text-xs text-[#525B6B] dark:text-[#94A3B8]">
                      {c.usageVi}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Examples & Related Vocabulary */}
      <div className="grid gap-5 md:grid-cols-2">
        <div className="rounded-xl border border-[#E2E6EC] bg-[#FFFFFF] p-5 dark:border-[#243044] dark:bg-[#131A26]">
          <h3 className="mb-3 text-sm font-semibold text-[#111827] dark:text-[#F3F4F6]">
            Ví dụ câu
          </h3>
          <div className="space-y-3">
            {w.examples.map((ex, idx) => (
              <div key={idx} className="rounded-lg bg-[#F8F9FB] p-3 dark:bg-[#0B0F17]">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-korean text-sm font-medium text-[#111827] dark:text-[#F3F4F6]">
                    {ex.korean}
                  </p>
                  <button
                    type="button"
                    onClick={() => speakKorean(ex.korean, 'normal')}
                    aria-label="Nghe câu ví dụ"
                    className="text-[#525B6B] hover:text-[#1E3A8A] dark:text-[#94A3B8]"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                {ex.romanization && (
                  <p className="mt-0.5 font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    {ex.romanization}
                  </p>
                )}
                <p className="mt-1 text-xs text-[#374151] dark:text-[#CBD5E1]">{ex.vietnamese}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4 rounded-xl border border-[#E2E6EC] bg-[#FFFFFF] p-5 text-sm dark:border-[#243044] dark:bg-[#131A26]">
          {w.collocations && w.collocations.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold text-[#111827] dark:text-[#F3F4F6]">
                Cụm từ thường đi cùng (Collocations)
              </h3>
              <p className="font-korean mt-1.5 text-[#374151] dark:text-[#CBD5E1]">
                {w.collocations.join(' · ')}
              </p>
            </div>
          )}
          {w.synonyms && w.synonyms.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold text-[#111827] dark:text-[#F3F4F6]">
                Từ đồng nghĩa
              </h3>
              <p className="font-korean mt-1.5 text-[#374151] dark:text-[#CBD5E1]">
                {w.synonyms.join(' · ')}
              </p>
            </div>
          )}
          {w.antonyms && w.antonyms.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold text-[#111827] dark:text-[#F3F4F6]">
                Từ trái nghĩa
              </h3>
              <p className="font-korean mt-1.5 text-[#374151] dark:text-[#CBD5E1]">
                {w.antonyms.join(' · ')}
              </p>
            </div>
          )}
          {w.relatedWords && w.relatedWords.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold text-[#111827] dark:text-[#F3F4F6]">
                Từ liên quan
              </h3>
              <p className="font-korean mt-1.5 text-[#374151] dark:text-[#CBD5E1]">
                {w.relatedWords.join(' · ')}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
