import { Bookmark, BookmarkCheck, Play, Volume2 } from 'lucide-react';
import { AnalysisResult, ArchiveItem, SaveModalDraft } from '../types/hangul';
import { findArchiveDuplicate } from '../utils/archiveMatch';
import { speakKorean } from '../utils/tts';

interface GrammarAnalyzerViewProps {
  result: AnalysisResult;
  archive: ArchiveItem[];
  onRequestSave: (draft: SaveModalDraft) => void;
  onOpenExistingArchive: (item: ArchiveItem) => void;
  onPracticeGrammar?: (item: ArchiveItem) => void;
}

export function GrammarAnalyzerView({
  result,
  archive,
  onRequestSave,
  onOpenExistingArchive,
  onPracticeGrammar,
}: GrammarAnalyzerViewProps) {
  const g = result.grammarDetail!;
  const dup = findArchiveDuplicate(archive, {
    category: 'grammar',
    dictionaryForm: g.pattern,
    korean: g.pattern,
    meaningVi: g.meaningVi,
    examples: g.examples,
  });

  const handleSave = () => {
    onRequestSave({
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
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[#E2E6EC] bg-[#FFFFFF] p-6 dark:border-[#243044] dark:bg-[#131A26]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs text-[#525B6B] dark:text-[#94A3B8]">
              <span className="font-medium text-[#1E3A8A] dark:text-[#60A5FA]">
                {result.contentTypeLabelVi}
              </span>
              <span aria-hidden="true"> · </span>
              <span>{g.name}</span>
              <span aria-hidden="true"> · </span>
              <span className="tabular-nums">TOPIK {g.topikLevel}</span>
            </div>

            <h2 className="font-korean mt-2.5 text-3xl font-bold text-[#111827] dark:text-[#F3F4F6]">
              {g.pattern}
            </h2>
            <p className="mt-2 font-mono text-sm font-medium text-[#1E3A8A] dark:text-[#60A5FA]">
              {g.formula}
            </p>
            <p className="mt-3 text-xl font-semibold text-[#111827] dark:text-[#F3F4F6]">
              {g.meaningVi}
            </p>
            <p className="text-sm text-[#525B6B] dark:text-[#94A3B8]">{g.meaningEn}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {dup.state === 'exact' ? (
              <>
                <button
                  type="button"
                  onClick={() => onOpenExistingArchive(dup.existing)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#16A34A]/35 bg-[#16A34A]/10 px-4 py-2 text-xs font-medium text-[#15803D] whitespace-nowrap dark:border-[#4ADE80]/40 dark:bg-[#16A34A]/20 dark:text-[#86EFAC]"
                >
                  <BookmarkCheck className="h-3.5 w-3.5" />
                  Đã lưu
                </button>
                {onPracticeGrammar && (
                  <button
                    type="button"
                    onClick={() => onPracticeGrammar(dup.existing)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] px-4 py-2 text-xs font-medium text-white hover:bg-[#1D4ED8] whitespace-nowrap dark:bg-[#2563EB]"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Luyện tập ngay
                  </button>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] px-4 py-2 text-xs font-medium text-white hover:bg-[#1D4ED8] whitespace-nowrap dark:bg-[#2563EB] dark:hover:bg-[#3B82F6]"
              >
                <Bookmark className="h-3.5 w-3.5" />
                Lưu ngữ pháp
              </button>
            )}
          </div>
        </div>

        <div className="mt-6 grid gap-5 border-t border-[#E2E6EC] pt-5 md:grid-cols-2 dark:border-[#243044]">
          <div className="space-y-4 text-sm">
            <div>
              <h3 className="text-xs font-semibold text-[#111827] dark:text-[#F3F4F6]">
                Điều kiện kết hợp &amp; quy tắc biến đổi
              </h3>
              <p className="mt-1.5 leading-relaxed text-[#374151] dark:text-[#CBD5E1]">
                {g.attachmentRulesVi}
              </p>
            </div>
            <div>
              <h3 className="text-xs font-semibold text-[#111827] dark:text-[#F3F4F6]">
                Ý nghĩa sắc thái &amp; ngữ cảnh
              </h3>
              <p className="mt-1.5 leading-relaxed text-[#374151] dark:text-[#CBD5E1]">
                {g.usageVi} {g.nuanceVi ?? ''}
              </p>
            </div>
          </div>

          <div className="space-y-4 text-sm">
            {(g.spokenUsageVi || g.writtenUsageVi) && (
              <div className="grid gap-3 sm:grid-cols-2">
                {g.spokenUsageVi && (
                  <div className="rounded-lg bg-[#F8F9FB] p-3 dark:bg-[#0B0F17]">
                    <div className="text-xs font-semibold text-[#111827] dark:text-[#F3F4F6]">
                      Văn nói
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#525B6B] dark:text-[#94A3B8]">
                      {g.spokenUsageVi}
                    </p>
                  </div>
                )}
                {g.writtenUsageVi && (
                  <div className="rounded-lg bg-[#F8F9FB] p-3 dark:bg-[#0B0F17]">
                    <div className="text-xs font-semibold text-[#111827] dark:text-[#F3F4F6]">
                      Văn viết
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#525B6B] dark:text-[#94A3B8]">
                      {g.writtenUsageVi}
                    </p>
                  </div>
                )}
              </div>
            )}
            {g.commonMistakesVi && (
              <div className="rounded-lg border border-[#D97706]/25 bg-[#D97706]/5 p-3 dark:border-[#FBBF24]/25 dark:bg-[#D97706]/10">
                <div className="text-xs font-semibold text-[#B45309] dark:text-[#FCD34D]">
                  Lỗi thường gặp
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#374151] dark:text-[#CBD5E1]">
                  {g.commonMistakesVi}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Examples */}
      <div className="rounded-xl border border-[#E2E6EC] bg-[#FFFFFF] p-5 dark:border-[#243044] dark:bg-[#131A26]">
        <h3 className="mb-3 text-sm font-semibold text-[#111827] dark:text-[#F3F4F6]">
          Ví dụ theo cấp độ
        </h3>
        <div className="grid gap-3 md:grid-cols-2">
          {g.examples.map((ex, idx) => (
            <div key={idx} className="rounded-lg bg-[#F8F9FB] p-3.5 dark:bg-[#0B0F17]">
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

      {/* Comparison Table with Similar Grammar */}
      {g.similarGrammar && g.similarGrammar.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-[#E2E6EC] bg-[#FFFFFF] dark:border-[#243044] dark:bg-[#131A26]">
          <div className="border-b border-[#E2E6EC] px-5 py-3 text-sm font-semibold text-[#111827] dark:border-[#243044] dark:text-[#F3F4F6]">
            So sánh với ngữ pháp gần nghĩa
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2E6EC] bg-[#F8F9FB] text-xs font-semibold text-[#525B6B] dark:border-[#243044] dark:bg-[#0B0F17] dark:text-[#94A3B8]">
                  <th className="px-5 py-2.5">Cấu trúc tương tự</th>
                  <th className="px-5 py-2.5">Ý nghĩa</th>
                  <th className="px-5 py-2.5">Điểm khác biệt cốt lõi</th>
                </tr>
              </thead>
              <tbody>
                {g.similarGrammar.map((sim, idx) => (
                  <tr
                    key={idx}
                    className="border-b border-[#E2E6EC] last:border-b-0 dark:border-[#243044]"
                  >
                    <td className="font-korean px-5 py-3 font-semibold text-[#111827] dark:text-[#F3F4F6]">
                      {sim.pattern}
                    </td>
                    <td className="px-5 py-3 text-[#374151] dark:text-[#CBD5E1]">{sim.meaningVi}</td>
                    <td className="px-5 py-3 text-xs leading-relaxed text-[#525B6B] dark:text-[#94A3B8]">
                      {sim.differenceVi}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
