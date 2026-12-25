import { Bookmark, BookmarkCheck, Volume2 } from 'lucide-react';
import { AnalysisResult, ArchiveItem, SaveModalDraft } from '../types/hangul';
import { findArchiveDuplicate, lookupArchiveKnowledge } from '../utils/archiveMatch';
import { speakKorean } from '../utils/tts';
import { KnowledgeStatusBadge } from './KnowledgeStatusBadge';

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
  const knowledge = lookupArchiveKnowledge(archive, {
    category: 'comparison',
    form: c.title,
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
      <div className="rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-6 shadow-[0_6px_24px_-10px_rgba(170,105,91,0.14)] dark:border-[#523E33] dark:bg-[#2E231D]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#735343] dark:text-[#D8BFA9]">
              <span className="font-extrabold text-[#B84A24] dark:text-[#FFB76D]">
                {result.contentTypeLabelVi}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums font-semibold">TOPIK {c.topikLevel}</span>
              <KnowledgeStatusBadge status={knowledge.status} />
            </div>
            <h2 className="font-korean mt-2 text-2xl font-bold text-[#4E3629] sm:text-3xl dark:text-[#FDF3E7]">
              {c.title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#6B4F3E] dark:text-[#E8D4C2]">
              {c.summaryTipVi}
            </p>
          </div>
          {dup.state === 'exact' ? (
            <button
              type="button"
              onClick={() => onOpenExistingArchive(dup.existing)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#9FAF64]/55 bg-[#B2D0B5]/45 px-4 py-2 text-xs font-extrabold text-[#315236] whitespace-nowrap dark:border-[#B2D0B5]/50 dark:bg-[#9FAF64]/28 dark:text-[#D4E69E]"
            >
              <BookmarkCheck className="h-3.5 w-3.5" />
              Đã lưu bảng so sánh
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#DD5A28] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#C74B1C] whitespace-nowrap dark:bg-[#FFB76D] dark:text-[#2E1E14]"
            >
              <Bookmark className="h-3.5 w-3.5" />
              Lưu nội dung so sánh
            </button>
          )}
        </div>

        {/* Item cards */}
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {c.items.map((item, idx) => (
            <div
              key={idx}
              className={`rounded-2xl p-4 ${
                idx % 2 === 0
                  ? 'bg-[#FEE8DD]/55 dark:bg-[#3A2C24]'
                  : 'bg-[#C8E4E8]/40 dark:bg-[#6C909E]/20'
              }`}
            >
              <div className="font-korean text-lg font-bold text-[#4E3629] dark:text-[#FDF3E7]">
                {item.label}
              </div>
              <div className="mt-0.5 text-xs font-bold text-[#B84A24] dark:text-[#FFB76D]">
                {item.meaningVi}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#6B4F3E] dark:text-[#E8D4C2]">
                {item.coreNuanceVi}
              </p>
              {item.attachmentRuleVi && (
                <p className="mt-1.5 font-mono text-[11px] font-semibold text-[#735343] dark:text-[#D8BFA9]">
                  {item.attachmentRuleVi}
                </p>
              )}
              <div className="mt-3 space-y-1.5 border-t border-dashed border-[#D8B69B]/70 pt-2.5 dark:border-[#523E33]">
                {item.examples.map((ex, eIdx) => (
                  <div key={eIdx} className="text-xs">
                    <button
                      type="button"
                      onClick={() => speakKorean(ex.korean, 'normal')}
                      className="font-korean inline-flex items-center gap-1 font-bold text-[#4E3629] hover:underline dark:text-[#FDF3E7]"
                    >
                      {ex.korean}
                      <Volume2 className="h-3 w-3 opacity-65" />
                    </button>
                    <div className="text-[#735343] dark:text-[#D8BFA9]">{ex.vietnamese}</div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Comparison Matrix */}
      <div className="overflow-hidden rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] shadow-[0_6px_24px_-10px_rgba(170,105,91,0.14)] dark:border-[#523E33] dark:bg-[#2E231D]">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#EBD8C3] bg-[#F9E5CC]/45 text-xs font-extrabold text-[#5C412E] dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#E8D4C2]">
                <th className="px-5 py-3">Tiêu chí so sánh</th>
                {c.items.map((it, i) => (
                  <th key={i} className="font-korean px-5 py-3 text-[#4E3629] dark:text-[#FDF3E7]">
                    {it.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {c.comparisonTable.map((row, rIdx) => (
                <tr
                  key={rIdx}
                  className="border-b border-[#EBD8C3]/70 last:border-b-0 dark:border-[#523E33]/80"
                >
                  <td className="px-5 py-3 font-bold text-[#4E3629] dark:text-[#FDF3E7]">
                    {row.aspect}
                  </td>
                  {row.items.map((cell, cIdx) => (
                    <td key={cIdx} className="px-5 py-3 text-xs text-[#6B4F3E] dark:text-[#E8D4C2]">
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
