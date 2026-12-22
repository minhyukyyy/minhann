import { Bookmark, BookmarkCheck, Volume2 } from 'lucide-react';
import { AnalysisResult, ArchiveItem, SaveModalDraft } from '../types/hangul';
import { findArchiveDuplicate } from '../utils/archiveMatch';
import { speakKorean } from '../utils/tts';

interface ComparisonAnalyzerViewProps {
  result: AnalysisResult;
  archive: ArchiveItem[];
  onRequestSave: (draft: SaveModalDraft) => void;
  onOpenExistingArchive: (item: ArchiveItem) => void;
}

export function ComparisonAnalyzerView({
  result,
  archive,
  onRequestSave,
  onOpenExistingArchive,
}: ComparisonAnalyzerViewProps) {
  const c = result.comparisonDetail!;
  const dup = findArchiveDuplicate(archive, {
    category: 'comparison',
    dictionaryForm: c.title,
    korean: c.title,
    meaningVi: c.summaryTipVi,
  });

  const handleSave = () => {
    onRequestSave({
      category: 'comparison',
      title: c.title,
      korean: c.title,
      dictionaryForm: c.title,
      canonicalKey: c.title,
      meaningVi: c.summaryTipVi,
      explanationVi: c.items.map((it) => `${it.label}: ${it.coreNuanceVi}`).join(' | '),
      topikLevel: c.topikLevel || 2,
      topic: 'So sánh ngữ pháp',
      examples: c.items.flatMap((it) => it.examples).slice(0, 4),
      comparisonSnapshot: c,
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
              <span className="tabular-nums">TOPIK {c.topikLevel}</span>
            </div>
            <h2 className="font-korean mt-2 text-2xl font-bold text-[#111827] sm:text-3xl dark:text-[#F3F4F6]">
              {c.title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#374151] dark:text-[#CBD5E1]">
              {c.summaryTipVi}
            </p>
          </div>
          {dup.state === 'exact' ? (
            <button
              type="button"
              onClick={() => onOpenExistingArchive(dup.existing)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#16A34A]/35 bg-[#16A34A]/10 px-4 py-2 text-xs font-medium text-[#15803D] whitespace-nowrap dark:border-[#4ADE80]/40 dark:bg-[#16A34A]/20 dark:text-[#86EFAC]"
            >
              <BookmarkCheck className="h-3.5 w-3.5" />
              Đã lưu bảng so sánh
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] px-4 py-2 text-xs font-medium text-white hover:bg-[#1D4ED8] whitespace-nowrap dark:bg-[#2563EB]"
            >
              <Bookmark className="h-3.5 w-3.5" />
              Lưu nội dung so sánh
            </button>
          )}
        </div>

        {/* Item cards */}
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {c.items.map((item, idx) => (
            <div key={idx} className="rounded-lg bg-[#F8F9FB] p-4 dark:bg-[#0B0F17]">
              <div className="font-korean text-lg font-bold text-[#111827] dark:text-[#F3F4F6]">
                {item.label}
              </div>
              <div className="mt-0.5 text-xs font-medium text-[#1E3A8A] dark:text-[#60A5FA]">
                {item.meaningVi}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#374151] dark:text-[#CBD5E1]">
                {item.coreNuanceVi}
              </p>
              {item.attachmentRuleVi && (
                <p className="mt-1.5 font-mono text-[11px] text-[#525B6B] dark:text-[#94A3B8]">
                  {item.attachmentRuleVi}
                </p>
              )}
              <div className="mt-3 space-y-1.5 border-t border-[#E2E6EC] pt-2.5 dark:border-[#243044]">
                {item.examples.map((ex, eIdx) => (
                  <div key={eIdx} className="text-xs">
                    <button
                      type="button"
                      onClick={() => speakKorean(ex.korean, 'normal')}
                      className="font-korean inline-flex items-center gap-1 font-medium text-[#111827] hover:underline dark:text-[#F3F4F6]"
                    >
                      {ex.korean}
                      <Volume2 className="h-3 w-3 opacity-60" />
                    </button>
                    <div className="text-[#525B6B] dark:text-[#94A3B8]">{ex.vietnamese}</div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Comparison Matrix */}
      <div className="overflow-hidden rounded-xl border border-[#E2E6EC] bg-[#FFFFFF] dark:border-[#243044] dark:bg-[#131A26]">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2E6EC] bg-[#F8F9FB] text-xs font-semibold text-[#525B6B] dark:border-[#243044] dark:bg-[#0B0F17] dark:text-[#94A3B8]">
                <th className="px-5 py-3">Tiêu chí so sánh</th>
                {c.items.map((it, i) => (
                  <th key={i} className="font-korean px-5 py-3 text-[#111827] dark:text-[#F3F4F6]">
                    {it.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {c.comparisonTable.map((row, rIdx) => (
                <tr
                  key={rIdx}
                  className="border-b border-[#E2E6EC] last:border-b-0 dark:border-[#243044]"
                >
                  <td className="px-5 py-3 font-medium text-[#111827] dark:text-[#F3F4F6]">
                    {row.aspect}
                  </td>
                  {row.items.map((cell, cIdx) => (
                    <td key={cIdx} className="px-5 py-3 text-xs text-[#374151] dark:text-[#CBD5E1]">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
