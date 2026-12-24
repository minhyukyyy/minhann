import { Bookmark, BookmarkCheck, History, RefreshCw, Volume2 } from 'lucide-react';
import { AnalysisResult, ArchiveItem, SaveModalDraft } from '../types/hangul';
import { lookupArchiveKnowledge } from '../utils/archiveMatch';
import { getColorClasses, getPosSpec } from '../utils/colorSystem';
import { hasSpecialPronunciation, speakKorean } from '../utils/tts';

interface WordAnalyzerViewProps {
  result: AnalysisResult;
  archive: ArchiveItem[];
  onRequestSave: (draft: SaveModalDraft) => void;
  onOpenExistingArchive: (item: ArchiveItem) => void;
  onReanalyzeDeep?: (text: string) => void;
  onViewHistory?: (item: ArchiveItem) => void;
}

export function WordAnalyzerView({
  result,
  archive,
  onRequestSave,
  onOpenExistingArchive,
  onReanalyzeDeep,
  onViewHistory,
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

  const knowledge = lookupArchiveKnowledge(archive, {
    category,
    form: w.dictionaryForm || w.word,
    meaningVi: w.meaningVi,
  });
  const savedItem = knowledge.item;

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
      <div className="rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-6 shadow-[0_6px_24px_-10px_rgba(170,105,91,0.14)] dark:border-[#523E33] dark:bg-[#2E231D]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#735343] dark:text-[#D8BFA9]">
              <span className="font-extrabold text-[#B84A24] dark:text-[#FFB76D]">
                {result.contentTypeLabelVi}
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] font-bold ${getColorClasses(posSpec)}`}
              >
                {posSpec.shortCode} · {w.posLabelVi}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums font-semibold">TOPIK {w.topikLevel}</span>
              {w.topic && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{w.topic}</span>
                </>
              )}
              {knowledge.status === 'saved_deep' && (
                <span className="rounded-full bg-[#B2D0B5]/55 px-2 py-0.5 text-[10px] font-extrabold text-[#315236] dark:bg-[#9FAF64]/28 dark:text-[#D4E69E]">
                  Đã lưu (Sâu)
                </span>
              )}
              {knowledge.status === 'saved_basic' && (
                <span className="rounded-full bg-[#FFDB7B]/55 px-2 py-0.5 text-[10px] font-extrabold text-[#734A08] dark:bg-[#EAAF3E]/25 dark:text-[#FFE099]">
                  Đã lưu (Cơ bản)
                </span>
              )}
              {knowledge.status === 'new' && (
                <span className="rounded-full bg-[#C8E4E8]/55 px-2 py-0.5 text-[10px] font-extrabold text-[#2D4F5C] dark:bg-[#6C909E]/25 dark:text-[#C8E4E8]">
                  Mới
                </span>
              )}
            </div>

            <h2 className="font-korean mt-3 text-4xl font-bold text-[#4E3629] dark:text-[#FDF3E7]">
              {w.dictionaryForm}
            </h2>
            {(w.pronunciation || w.hangulReading) && (() => {
              const guideText = w.pronunciation || w.hangulReading || '';
              const isSpecial = hasSpecialPronunciation(w.dictionaryForm, guideText);
              return (
                <div
                  className={`mt-2.5 inline-flex flex-wrap items-center gap-2 rounded-full px-3.5 py-1 text-xs font-semibold ${
                    isSpecial
                      ? 'bg-[#C8E4E8]/55 text-[#224452] dark:bg-[#6C909E]/28 dark:text-[#D5EDF1]'
                      : 'bg-[#F9E5CC]/45 text-[#6B4F3E] dark:bg-[#3A2C24] dark:text-[#D8BFA9]'
                  }`}
                >
                  <span>Hướng dẫn phát âm:</span>
                  <span className="font-korean font-bold">[{guideText}]</span>
                  {isSpecial && (
                    <span className="rounded-full bg-[#FFFDF9]/85 px-2 py-0.5 text-[10px] font-extrabold text-[#B84A24] dark:bg-[#2E231D] dark:text-[#FFB76D]">
                      Có nối / biến âm
                    </span>
                  )}
                </div>
              );
            })()}

            <p className="mt-3 text-xl font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
              {w.meaningVi}
            </p>
            <p className="text-sm font-medium text-[#735343] dark:text-[#D8BFA9]">{w.meaningEn}</p>
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:shrink-0">
            <button
              type="button"
              onClick={() => speakKorean(w.dictionaryForm, 'normal')}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD8C3] bg-[#F9E5CC]/45 px-3.5 py-2 text-xs font-bold text-[#5C412E] hover:bg-[#F9E5CC]/85 whitespace-nowrap dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#E8D4C2] dark:hover:bg-[#523E33]"
            >
              <Volume2 className="h-3.5 w-3.5 text-[#AA695B] dark:text-[#FFB76D]" />
              Nghe
            </button>
            {onReanalyzeDeep && (
              <button
                type="button"
                onClick={() => onReanalyzeDeep(w.dictionaryForm)}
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
              </>
            ) : (
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#DD5A28] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#C74B1C] whitespace-nowrap dark:bg-[#FFB76D] dark:text-[#2E1E14] dark:hover:bg-[#FFC785]"
              >
                <Bookmark className="h-3.5 w-3.5" />
                Lưu vào Lưu trữ
              </button>
            )}
          </div>
        </div>

        <div className="mt-6 space-y-4 border-t border-dashed border-[#EBD8C3] pt-5 dark:border-[#523E33]">
          <div className="grid gap-4 lg:grid-cols-2">
            {/* 1. Giải thích & ngữ cảnh */}
            <div className="rounded-2xl border border-[#FBC9AE]/70 bg-[#FEE8DD]/45 p-4 sm:p-5 dark:border-[#6B5142] dark:bg-[#3A2C24]/85">
              <div className="mb-2.5 flex items-center gap-2">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#DD5A28] text-[11px] font-extrabold text-white dark:bg-[#FFB76D] dark:text-[#2E1E14]">
                  1
                </span>
                <h3 className="text-sm font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
                  Giải thích chi tiết &amp; cách dùng
                </h3>
              </div>

              <div className="space-y-2 text-sm leading-relaxed text-[#5C412E] dark:text-[#E8D4C2]">
                {w.detailedExplanationVi
                  .split(/(?<=[.!?])\s+/)
                  .map((s) => s.trim())
                  .filter(Boolean)
                  .map((line, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <span
                        aria-hidden="true"
                        className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#DD5A28] dark:bg-[#FFB76D]"
                      />
                      <p className="font-korean">{line}</p>
                    </div>
                  ))}
              </div>

              {w.meaningInContextVi && (
                <div className="mt-3.5 rounded-xl border border-[#EBD8C3]/80 bg-[#FFFDF9]/85 px-3.5 py-2.5 text-xs leading-relaxed text-[#5C412E] dark:border-[#523E33] dark:bg-[#2E231D] dark:text-[#E8D4C2]">
                  <strong className="text-[#B84A24] dark:text-[#FFB76D]">
                    Trong ngữ cảnh thực tế:{' '}
                  </strong>
                  {w.meaningInContextVi}
                </div>
              )}

              {w.otherMeaningsVi && w.otherMeaningsVi.length > 0 && (
                <div className="mt-3">
                  <div className="mb-1.5 text-[11px] font-extrabold text-[#8C6B59] dark:text-[#C9B09A]">
                    Các nét nghĩa liên quan
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {w.otherMeaningsVi.map((meaning, idx) => (
                      <span
                        key={idx}
                        className="rounded-full border border-[#EBD8C3] bg-[#FFFDF9] px-2.5 py-0.5 text-[11px] font-bold text-[#5C412E] dark:border-[#523E33] dark:bg-[#2E231D] dark:text-[#E8D4C2]"
                      >
                        {meaning}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 2. Cấu tạo từ & 3. Nguồn gốc Hanja */}
            <div className="space-y-4">
              {w.wordFormation && (
                <div className="rounded-2xl border border-[#B2D0B5]/70 bg-[#B2D0B5]/25 p-4 sm:p-5 dark:border-[#9FAF64]/45 dark:bg-[#9FAF64]/16">
                  <div className="mb-2.5 flex items-center gap-2">
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#9FAF64] text-[11px] font-extrabold text-white dark:bg-[#B9D672] dark:text-[#232F17]">
                      2
                    </span>
                    <h3 className="text-sm font-extrabold text-[#315236] dark:text-[#D4E69E]">
                      Cấu tạo từ &amp; bóc tách thành phần
                    </h3>
                  </div>

                  {w.wordFormation.includes('+') ? (
                    <div className="flex flex-wrap items-center gap-2">
                      {w.wordFormation.split('+').map((rawPart, idx, arr) => {
                        const part = rawPart.trim();
                        const parenMatch = part.match(/^([^(]+)\((.+)\)$/);
                        return (
                          <div key={idx} className="inline-flex items-center gap-2">
                            <div className="rounded-xl border border-[#9FAF64]/50 bg-[#FFFDF9]/90 px-3 py-2 dark:border-[#B9D672]/35 dark:bg-[#2E231D]">
                              {parenMatch ? (
                                <>
                                  <div className="font-korean text-sm font-extrabold text-[#315236] dark:text-[#D4E69E]">
                                    {parenMatch[1].trim()}
                                  </div>
                                  <div className="text-[11px] font-semibold text-[#6B4F3E] dark:text-[#D8BFA9]">
                                    {parenMatch[2].trim()}
                                  </div>
                                </>
                              ) : (
                                <span className="font-korean text-sm font-bold text-[#315236] dark:text-[#D4E69E]">
                                  {part}
                                </span>
                              )}
                            </div>
                            {idx < arr.length - 1 && (
                              <span
                                aria-hidden="true"
                                className="text-base font-extrabold text-[#7A8F41] dark:text-[#B9D672]"
                              >
                                +
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="font-korean text-sm leading-relaxed text-[#4E3629] dark:text-[#E8D4C2]">
                      {w.wordFormation}
                    </p>
                  )}
                </div>
              )}

              {w.hanjaOrigin && (
                <div className="rounded-2xl border border-[#ADCCD1]/70 bg-[#C8E4E8]/32 p-4 sm:p-5 dark:border-[#6C909E]/45 dark:bg-[#6C909E]/16">
                  <div className="mb-2 flex items-center gap-2">
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#6C909E] text-[11px] font-extrabold text-white dark:bg-[#ADCCD1] dark:text-[#1F3138]">
                      {w.wordFormation ? '3' : '2'}
                    </span>
                    <h3 className="text-sm font-extrabold text-[#2D4F5C] dark:text-[#C8E4E8]">
                      Nguồn gốc Hán-Hàn (Hanja)
                    </h3>
                  </div>
                  {(() => {
                    const hanjaMatch = w.hanjaOrigin.match(/^([^(]+)\((.+)\)$/);
                    if (!hanjaMatch) {
                      return (
                        <p className="font-korean text-sm leading-relaxed text-[#3F4E54] dark:text-[#E0ECEF]">
                          {w.hanjaOrigin}
                        </p>
                      );
                    }
                    return (
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="font-korean rounded-xl border border-[#ADCCD1] bg-[#FFFDF9]/90 px-3 py-1.5 text-lg font-bold tracking-wider text-[#2D4F5C] dark:border-[#6C909E]/55 dark:bg-[#2E231D] dark:text-[#C8E4E8]">
                          {hanjaMatch[1].trim()}
                        </span>
                        <span className="text-xs leading-relaxed font-medium text-[#3F4E54] sm:text-sm dark:text-[#E0ECEF]">
                          {hanjaMatch[2].trim()}
                        </span>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Conjugations & Honorifics */}
      {((w.conjugations?.length ?? 0) + (w.honorificForms?.length ?? 0)) > 0 && (
        <div className="overflow-hidden rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] shadow-[0_6px_24px_-10px_rgba(170,105,91,0.14)] dark:border-[#523E33] dark:bg-[#2E231D]">
          <div className="border-b border-dashed border-[#EBD8C3] px-5 py-3.5 text-sm font-extrabold text-[#4E3629] dark:border-[#523E33] dark:text-[#FDF3E7]">
            Các dạng biến đổi &amp; cách chia phổ biến
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#EBD8C3] bg-[#F9E5CC]/45 text-xs font-extrabold text-[#5C412E] dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#E8D4C2]">
                  <th className="px-5 py-2.5">Dạng chia</th>
                  <th className="px-5 py-2.5">Tiếng Hàn</th>
                  <th className="px-5 py-2.5">Cách sử dụng</th>
                </tr>
              </thead>
              <tbody>
                {[...(w.conjugations ?? []), ...(w.honorificForms ?? [])].map((c, idx) => (
                  <tr
                    key={idx}
                    className="border-b border-[#EBD8C3]/70 last:border-b-0 dark:border-[#523E33]/80"
                  >
                    <td className="px-5 py-2.5 font-bold text-[#4E3629] dark:text-[#FDF3E7]">
                      {c.formName}
                      {c.isHonorific ? ' (Kính ngữ)' : ''}
                    </td>
                    <td className="font-korean px-5 py-2.5 font-bold text-[#B84A24] dark:text-[#FFB76D]">
                      <button
                        type="button"
                        onClick={() => speakKorean(c.korean, 'normal')}
                        className="inline-flex items-center gap-1.5 hover:underline"
                      >
                        {c.korean}
                        <Volume2 className="h-3.5 w-3.5 opacity-70" />
                      </button>
                    </td>
                    <td className="px-5 py-2.5 text-xs text-[#735343] dark:text-[#D8BFA9]">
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
        <div className="rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-5 shadow-[0_6px_24px_-10px_rgba(170,105,91,0.14)] dark:border-[#523E33] dark:bg-[#2E231D]">
          <h3 className="mb-3 text-sm font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
            Ví dụ câu
          </h3>
          <div className="space-y-3">
            {w.examples.map((ex, idx) => (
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

        <div className="space-y-4 rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-5 text-sm shadow-[0_6px_24px_-10px_rgba(170,105,91,0.14)] dark:border-[#523E33] dark:bg-[#2E231D]">
          {w.collocations && w.collocations.length > 0 && (
            <div>
              <h3 className="text-xs font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
                Cụm từ thường đi cùng (Collocations)
              </h3>
              <p className="font-korean mt-1.5 text-[#6B4F3E] dark:text-[#E8D4C2]">
                {w.collocations.join(' · ')}
              </p>
            </div>
          )}
          {w.synonyms && w.synonyms.length > 0 && (
            <div>
              <h3 className="text-xs font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
                Từ đồng nghĩa
              </h3>
              <p className="font-korean mt-1.5 text-[#6B4F3E] dark:text-[#E8D4C2]">
                {w.synonyms.join(' · ')}
              </p>
            </div>
          )}
          {w.antonyms && w.antonyms.length > 0 && (
            <div>
              <h3 className="text-xs font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
                Từ trái nghĩa
              </h3>
              <p className="font-korean mt-1.5 text-[#6B4F3E] dark:text-[#E8D4C2]">
                {w.antonyms.join(' · ')}
              </p>
            </div>
          )}
          {w.relatedWords && w.relatedWords.length > 0 && (
            <div>
              <h3 className="text-xs font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
                Từ liên quan
              </h3>
              <p className="font-korean mt-1.5 text-[#6B4F3E] dark:text-[#E8D4C2]">
                {w.relatedWords.join(' · ')}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
