import { Bookmark, BookmarkCheck, History, Play, RefreshCw, Volume2 } from 'lucide-react';
import { AnalysisResult, ArchiveItem, SaveModalDraft } from '../types/hangul';
import { lookupArchiveKnowledge } from '../utils/archiveMatch';
import { speakKorean } from '../utils/tts';

interface GrammarAnalyzerViewProps {
  result: AnalysisResult;
  archive: ArchiveItem[];
  onRequestSave: (draft: SaveModalDraft) => void;
  onOpenExistingArchive: (item: ArchiveItem) => void;
  onPracticeGrammar?: (item: ArchiveItem) => void;
  onReanalyzeDeep?: (text: string) => void;
  onViewHistory?: (item: ArchiveItem) => void;
}

export function GrammarAnalyzerView({
  result,
  archive,
  onRequestSave,
  onOpenExistingArchive,
  onPracticeGrammar,
  onReanalyzeDeep,
  onViewHistory,
}: GrammarAnalyzerViewProps) {
  const g = result.grammarDetail!;
  const knowledge = lookupArchiveKnowledge(archive, {
    category: 'grammar',
    form: g.canonicalPattern || g.pattern,
    meaningVi: g.meaningVi,
  });
  const savedItem = knowledge.item;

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
      <div className="rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-6 shadow-[0_6px_24px_-10px_rgba(170,105,91,0.14)] dark:border-[#523E33] dark:bg-[#2E231D]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs text-[#735343] dark:text-[#D8BFA9]">
              <span className="font-extrabold text-[#B84A24] dark:text-[#FFB76D]">
                {result.contentTypeLabelVi}
              </span>
              <span aria-hidden="true"> · </span>
              <span>{g.name}</span>
              <span aria-hidden="true"> · </span>
              <span className="tabular-nums font-semibold">TOPIK {g.topikLevel}</span>
              {knowledge.status === 'saved_deep' && (
                <span className="ml-2 rounded-full bg-[#B2D0B5]/55 px-2 py-0.5 text-[10px] font-extrabold text-[#315236] dark:bg-[#9FAF64]/28 dark:text-[#D4E69E]">
                  Đã lưu (Sâu)
                </span>
              )}
              {knowledge.status === 'saved_basic' && (
                <span className="ml-2 rounded-full bg-[#FFDB7B]/55 px-2 py-0.5 text-[10px] font-extrabold text-[#734A08] dark:bg-[#EAAF3E]/25 dark:text-[#FFE099]">
                  Đã lưu (Cơ bản)
                </span>
              )}
              {knowledge.status === 'new' && (
                <span className="ml-2 rounded-full bg-[#C8E4E8]/55 px-2 py-0.5 text-[10px] font-extrabold text-[#2D4F5C] dark:bg-[#6C909E]/25 dark:text-[#C8E4E8]">
                  Mới
                </span>
              )}
            </div>

            <h2 className="font-korean mt-2.5 text-3xl font-bold text-[#4E3629] dark:text-[#FDF3E7]">
              {g.pattern}
            </h2>
            <p className="font-korean mt-2 inline-block rounded-full bg-[#FEE8DD]/80 px-3.5 py-1 text-xs font-bold tracking-wide text-[#B84A24] dark:bg-[#3A2C24] dark:text-[#FFB76D]">
              {g.formula}
            </p>
            <p className="mt-3 text-xl font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
              {g.meaningVi}
            </p>
            <p className="text-sm font-medium text-[#735343] dark:text-[#D8BFA9]">{g.meaningEn}</p>
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:shrink-0">
            {onReanalyzeDeep && (
              <button
                type="button"
                onClick={() => onReanalyzeDeep(g.pattern)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#ADCCD1]/80 bg-[#C8E4E8]/40 px-3.5 py-2 text-xs font-bold text-[#2D4F5C] hover:bg-[#C8E4E8]/75 whitespace-nowrap dark:border-[#6C909E]/55 dark:bg-[#6C909E]/20 dark:text-[#C8E4E8]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Phân tích lại
              </button>
            )}
            {savedItem && onViewHistory && (
              <button
                type="button"
                onClick={() => onViewHistory(savedItem)}
                title={`Xem lịch sử phiên bản (v${savedItem.currentVersion || 1})`}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD8C3] bg-[#FFFDF9] px-3 py-2 text-xs font-bold text-[#6B4F3E] hover:bg-[#F9E5CC]/60 whitespace-nowrap dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#E8D4C2]"
              >
                <History className="h-3.5 w-3.5" />
                v{savedItem.currentVersion || 1}
              </button>
            )}
            {savedItem ? (
              <>
                <button
                  type="button"
                  onClick={() => onOpenExistingArchive(savedItem)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD8C3] bg-[#FFFBF5] px-3.5 py-2 text-xs font-bold text-[#5C412E] hover:bg-[#F9E5CC]/70 whitespace-nowrap dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#E8D4C2]"
                >
                  Xem kiến thức đã lưu
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  title="Xem hoặc cập nhật bản phân tích chi tiết vào mục đã lưu"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#9FAF64]/55 bg-[#B2D0B5]/45 px-4 py-2 text-xs font-extrabold text-[#315236] hover:bg-[#B2D0B5]/70 whitespace-nowrap dark:border-[#B2D0B5]/50 dark:bg-[#9FAF64]/28 dark:text-[#D4E69E]"
                >
                  <BookmarkCheck className="h-3.5 w-3.5" />
                  Cập nhật kiến thức đã lưu
                </button>
                {onPracticeGrammar && (
                  <button
                    type="button"
                    onClick={() => onPracticeGrammar(savedItem)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#DD5A28] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#C74B1C] whitespace-nowrap dark:bg-[#FFB76D] dark:text-[#2E1E14]"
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
                className="inline-flex items-center gap-1.5 rounded-full bg-[#DD5A28] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#C74B1C] whitespace-nowrap dark:bg-[#FFB76D] dark:text-[#2E1E14] dark:hover:bg-[#FFC785]"
              >
                <Bookmark className="h-3.5 w-3.5" />
                Lưu ngữ pháp
              </button>
            )}
          </div>
        </div>

        <div className="mt-6 space-y-4 border-t border-dashed border-[#EBD8C3] pt-5 dark:border-[#523E33]">
          {/* Step 1: Ý nghĩa & hoàn cảnh sử dụng */}
          <div className="rounded-2xl border border-[#FBC9AE]/70 bg-[#FEE8DD]/45 p-4 sm:p-5 dark:border-[#6B5142] dark:bg-[#3A2C24]/85">
            <div className="mb-2.5 flex items-center gap-2">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#DD5A28] text-[11px] font-extrabold text-white dark:bg-[#FFB76D] dark:text-[#2E1E14]">
                1
              </span>
              <h3 className="text-sm font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
                Ý nghĩa &amp; hoàn cảnh sử dụng
              </h3>
            </div>
            <div
              className={
                g.nuanceVi ? 'grid gap-3.5 lg:grid-cols-[1.25fr_1fr] lg:items-start' : ''
              }
            >
              <p className="text-sm leading-relaxed text-[#5C412E] dark:text-[#E8D4C2]">
                {g.usageVi}
              </p>
              {g.nuanceVi && (
                <div className="rounded-xl border border-[#EBD8C3]/80 bg-[#FFFDF9]/85 px-3.5 py-2.5 text-xs leading-relaxed text-[#5C412E] dark:border-[#523E33] dark:bg-[#2E231D] dark:text-[#E8D4C2]">
                  <span className="font-extrabold text-[#B84A24] dark:text-[#FFB76D]">
                    Sắc thái biểu đạt:{' '}
                  </span>
                  {g.nuanceVi}
                </div>
              )}
            </div>
          </div>

          {/* Step 2: Quy tắc ghép & biến đổi */}
          <div className="rounded-2xl border border-[#ADCCD1]/70 bg-[#C8E4E8]/32 p-4 sm:p-5 dark:border-[#6C909E]/45 dark:bg-[#6C909E]/16">
            <div className="mb-2.5 flex items-center gap-2">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#6C909E] text-[11px] font-extrabold text-white dark:bg-[#ADCCD1] dark:text-[#1F3138]">
                2
              </span>
              <h3 className="text-sm font-extrabold text-[#2D4F5C] dark:text-[#C8E4E8]">
                Quy tắc ghép &amp; biến đổi
              </h3>
            </div>

            <div
              className={
                g.conjugationNotesVi || g.specialCasesVi
                  ? 'grid gap-4 lg:grid-cols-[1.25fr_1fr] lg:items-start'
                  : ''
              }
            >
              <div>
                <div className="space-y-2 text-xs leading-relaxed text-[#3F4E54] sm:text-sm dark:text-[#E0ECEF]">
                  {g.attachmentRulesVi
                    .split(/(?<=[.!?])\s+/)
                    .map((s) => s.trim())
                    .filter(Boolean)
                    .map((rule, idx) => (
                      <div key={idx} className="flex items-start gap-2">
                        <span
                          aria-hidden="true"
                          className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#6C909E] dark:bg-[#ADCCD1]"
                        />
                        <p className="font-korean">{rule}</p>
                      </div>
                    ))}
                </div>

                {/* Extract quick Hangul transformation chips (e.g. 먹다 → 먹을 수 있다) */}
                {(() => {
                  const pairs = Array.from(
                    `${g.attachmentRulesVi} ${g.specialCasesVi || ''} ${g.commonMistakesVi || ''}`.matchAll(
                      /([\uAC00-\uD7AF]+)\s*(?:→|->)\s*([\uAC00-\uD7AF\s]+?)(?=[,.;)]|$)/g
                    )
                  ).slice(0, 8);
                  if (pairs.length === 0) return null;
                  return (
                    <div className="mt-3.5">
                      <div className="mb-1.5 text-[11px] font-bold text-[#2D4F5C]/80 dark:text-[#C8E4E8]/80">
                        Chạm để nghe ví dụ biến đổi:
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {pairs.map((m, idx) => {
                          const before = m[1].trim();
                          const after = m[2].trim();
                          return (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => speakKorean(after, 'normal')}
                              title={`Nhấn để nghe "${after}"`}
                              className="font-korean inline-flex items-center gap-1 rounded-full border border-[#ADCCD1] bg-[#FFFDF9]/90 px-2.5 py-1 text-[11px] font-bold text-[#2D4F5C] hover:bg-[#FFFFFF] dark:border-[#6C909E]/55 dark:bg-[#2E231D] dark:text-[#C8E4E8]"
                            >
                              <span className="opacity-75">{before}</span>
                              <span
                                aria-hidden="true"
                                className="text-[#DD5A28] dark:text-[#FFB76D]"
                              >
                                →
                              </span>
                              <span>{after}</span>
                              <Volume2 className="h-3 w-3 opacity-65" />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
              </div>

              {(g.conjugationNotesVi || g.specialCasesVi) && (
                <div className="space-y-2.5 text-xs leading-relaxed text-[#3F4E54] dark:text-[#E0ECEF]">
                  {g.conjugationNotesVi && (
                    <div className="rounded-xl border border-[#ADCCD1]/75 bg-[#FFFDF9]/80 px-3.5 py-2.5 dark:border-[#6C909E]/40 dark:bg-[#2E231D]/85">
                      <div className="font-extrabold text-[#2D4F5C] dark:text-[#C8E4E8]">
                        Biến thể thì &amp; phủ định
                      </div>
                      <p className="font-korean mt-1">{g.conjugationNotesVi}</p>
                    </div>
                  )}
                  {g.specialCasesVi && (
                    <div className="rounded-xl border border-[#ADCCD1]/75 bg-[#FFFDF9]/80 px-3.5 py-2.5 dark:border-[#6C909E]/40 dark:bg-[#2E231D]/85">
                      <div className="font-extrabold text-[#2D4F5C] dark:text-[#C8E4E8]">
                        Trường hợp đặc biệt
                      </div>
                      <p className="font-korean mt-1">{g.specialCasesVi}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Step 3: Văn nói vs Văn viết */}
          {(g.spokenUsageVi || g.writtenUsageVi) && (
            <div>
              <div className="mb-2 flex items-center gap-2">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#9FAF64] text-[11px] font-extrabold text-white dark:bg-[#B9D672] dark:text-[#232F17]">
                  3
                </span>
                <h3 className="text-sm font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
                  Phân biệt Văn nói &amp; Văn viết
                </h3>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {g.spokenUsageVi && (
                  <div className="rounded-2xl border border-[#B2D0B5]/65 bg-[#B2D0B5]/25 p-4 dark:border-[#9FAF64]/40 dark:bg-[#9FAF64]/15">
                    <div className="text-xs font-extrabold text-[#315236] dark:text-[#D4E69E]">
                      Văn nói (Giao tiếp hằng ngày)
                    </div>
                    <p className="font-korean mt-1.5 text-xs leading-relaxed text-[#4E3629] sm:text-[13px] dark:text-[#E8D4C2]">
                      {g.spokenUsageVi}
                    </p>
                  </div>
                )}
                {g.writtenUsageVi && (
                  <div className="rounded-2xl border border-[#EBD8C3] bg-[#F9E5CC]/45 p-4 dark:border-[#523E33] dark:bg-[#3A2C24]">
                    <div className="text-xs font-extrabold text-[#5C412E] dark:text-[#F6E2C7]">
                      Văn viết (Trang trọng / Học thuật)
                    </div>
                    <p className="font-korean mt-1.5 text-xs leading-relaxed text-[#4E3629] sm:text-[13px] dark:text-[#E8D4C2]">
                      {g.writtenUsageVi}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Step 4: Lỗi thường gặp & mẹo tránh sai */}
          {g.commonMistakesVi && (
            <div className="rounded-2xl border border-[#EAAF3E]/55 bg-[#FFDB7B]/28 p-4 sm:p-5 dark:border-[#FFDB7B]/35 dark:bg-[#EAAF3E]/16">
              <div className="mb-1.5 flex items-center gap-2">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#EAAF3E] text-[11px] font-extrabold text-[#4E3629] dark:bg-[#FFD283]">
                  4
                </span>
                <h3 className="text-sm font-extrabold text-[#734A08] dark:text-[#FFE099]">
                  Lỗi thường gặp &amp; lưu ý ghi nhớ
                </h3>
              </div>
              <div className="space-y-1.5 text-xs leading-relaxed text-[#5C412E] sm:text-[13px] dark:text-[#F6E9DC]">
                {g.commonMistakesVi
                  .split(/(?<=[.!?])\s+/)
                  .map((s) => s.trim())
                  .filter(Boolean)
                  .map((line, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <span
                        aria-hidden="true"
                        className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#D98218] dark:bg-[#FFE099]"
                      />
                      <p className="font-korean">{line}</p>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Examples */}
      <div className="rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-5 shadow-[0_6px_24px_-10px_rgba(170,105,91,0.14)] dark:border-[#523E33] dark:bg-[#2E231D]">
        <h3 className="mb-3 text-sm font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
          Ví dụ theo cấp độ
        </h3>
        <div className="grid gap-3 md:grid-cols-2">
          {g.examples.map((ex, idx) => (
            <div key={idx} className="rounded-2xl bg-[#F9E5CC]/40 p-3.5 dark:bg-[#3A2C24]">
              <div className="flex items-start justify-between gap-2">
                <p className="font-korean text-sm font-semibold text-[#4E3629] dark:text-[#FDF3E7]">
                  {ex.korean}
                </p>
                <button
                  type="button"
                  onClick={() => speakKorean(ex.korean, 'normal')}
                  aria-label="Nghe câu ví dụ"
                  className="rounded-full p-1 text-[#8C6B59] hover:bg-[#FEE8DD] hover:text-[#B84A24] dark:text-[#D8BFA9]"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="mt-1 text-xs text-[#6B4F3E] dark:text-[#E8D4C2]">{ex.vietnamese}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Comparison Table with Similar Grammar */}
      {g.similarGrammar && g.similarGrammar.length > 0 && (
        <div className="overflow-hidden rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] shadow-[0_6px_24px_-10px_rgba(170,105,91,0.14)] dark:border-[#523E33] dark:bg-[#2E231D]">
          <div className="border-b border-dashed border-[#EBD8C3] px-5 py-3.5 text-sm font-extrabold text-[#4E3629] dark:border-[#523E33] dark:text-[#FDF3E7]">
            So sánh với ngữ pháp gần nghĩa
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#EBD8C3] bg-[#F9E5CC]/45 text-xs font-extrabold text-[#5C412E] dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#E8D4C2]">
                  <th className="px-5 py-2.5">Cấu trúc tương tự</th>
                  <th className="px-5 py-2.5">Ý nghĩa</th>
                  <th className="px-5 py-2.5">Điểm khác biệt cốt lõi</th>
                </tr>
              </thead>
              <tbody>
                {g.similarGrammar.map((sim, idx) => (
                  <tr
                    key={idx}
                    className="border-b border-[#EBD8C3]/70 last:border-b-0 dark:border-[#523E33]/80"
                  >
                    <td className="font-korean px-5 py-3 font-bold text-[#4E3629] dark:text-[#FDF3E7]">
                      {sim.pattern}
                    </td>
                    <td className="px-5 py-3 text-[#6B4F3E] dark:text-[#E8D4C2]">{sim.meaningVi}</td>
                    <td className="px-5 py-3 text-xs leading-relaxed text-[#735343] dark:text-[#D8BFA9]">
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
