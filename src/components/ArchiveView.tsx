import { useMemo, useState } from 'react';
import { Flame, History, Pencil, Play, Search, Trash2, Volume2 } from 'lucide-react';
import { ArchiveCategory, ArchiveItem, MasteryStatus } from '../types/hangul';
import { computeArchiveMetrics, DAY_MS, formatIntervalLabelVi, isDueForReview } from '../utils/srs';
import { StreakState } from '../utils/streak';
import { speakKorean } from '../utils/tts';
import { DoodleBlobCluster, DoodleSageCloud, DoodleSparkle } from './DoodleIcons';

interface ArchiveViewProps {
  archive: ArchiveItem[];
  streak: StreakState;
  onStartReview: (items?: ArchiveItem[]) => void;
  onOpenSavedItem: (item: ArchiveItem) => void;
  onEditItem: (item: ArchiveItem) => void;
  onViewHistory?: (item: ArchiveItem) => void;
  onDeleteItem: (id: string) => void;
  onGoToAnalyzer: () => void;
}

type FilterTab = 'all' | ArchiveCategory;

const TAB_LABELS: { id: FilterTab; label: string }[] = [
  { id: 'all', label: 'Toàn bộ' },
  { id: 'vocabulary', label: 'Từ vựng' },
  { id: 'grammar', label: 'Ngữ pháp' },
  { id: 'sentence', label: 'Câu' },
  { id: 'phrase', label: 'Cụm từ' },
  { id: 'comparison', label: 'So sánh' },
];

const CATEGORY_SHORT_VI: Record<ArchiveCategory, string> = {
  vocabulary: 'Từ vựng',
  grammar: 'Ngữ pháp',
  sentence: 'Câu',
  phrase: 'Cụm từ',
  comparison: 'So sánh',
};

const CATEGORY_BADGE_CLS: Record<ArchiveCategory, string> = {
  vocabulary: 'bg-[#C8E4E8]/60 text-[#315462] dark:bg-[#6C909E]/30 dark:text-[#C8E4E8]',
  grammar: 'bg-[#FEE8DD] text-[#B84A24] dark:bg-[#F97940]/25 dark:text-[#FFC4A8]',
  sentence: 'bg-[#B2D0B5]/50 text-[#315236] dark:bg-[#9FAF64]/28 dark:text-[#D4E69E]',
  phrase: 'bg-[#FFDB7B]/50 text-[#734A08] dark:bg-[#EAAF3E]/25 dark:text-[#FFE099]',
  comparison: 'bg-[#FFCCCC]/55 text-[#832C22] dark:bg-[#E8755B]/25 dark:text-[#FFD2CC]',
};

const MASTERY_LABEL_VI: Record<MasteryStatus, string> = {
  new: 'Mới lưu',
  learning: 'Đang học',
  mastered: 'Đã thuộc',
};

export function ArchiveView({
  archive,
  streak,
  onStartReview,
  onOpenSavedItem,
  onEditItem,
  onViewHistory,
  onDeleteItem,
  onGoToAnalyzer,
}: ArchiveViewProps) {
  const [tab, setTab] = useState<FilterTab>('all');
  const [search, setSearch] = useState('');
  const [topikFilter, setTopikFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'alpha' | 'due' | 'difficulty'>('recent');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const metrics = useMemo(() => computeArchiveMetrics(archive), [archive]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = archive.filter((item) => {
      if (tab !== 'all' && item.category !== tab) return false;
      if (topikFilter !== 'all' && item.topikLevel !== Number(topikFilter)) return false;
      if (statusFilter === 'due' && !isDueForReview(item)) return false;
      if (statusFilter === 'new' && item.srs.mastery !== 'new') return false;
      if (statusFilter === 'learning' && item.srs.mastery !== 'learning') return false;
      if (statusFilter === 'mastered' && item.srs.mastery !== 'mastered') return false;
      if (q) {
        const hay = `${item.korean} ${item.dictionaryForm} ${item.meaningVi} ${item.topic} ${item.folder} ${item.tags.join(' ')} ${item.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'alpha') return a.korean.localeCompare(b.korean, 'ko');
      if (sortBy === 'due') return a.srs.nextReviewAt - b.srs.nextReviewAt;
      if (sortBy === 'difficulty') return a.srs.easeFactor - b.srs.easeFactor;
      return b.updatedAt - a.updatedAt;
    });
  }, [archive, tab, search, topikFilter, statusFilter, sortBy]);

  return (
    <div className="space-y-6">
      {/* Header row + Review Today banner */}
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-6 shadow-[0_8px_28px_-12px_rgba(170,105,91,0.14)] lg:col-span-2 dark:border-[#523E33] dark:bg-[#2E231D]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="text-xl font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
                Kho lưu trữ của minhann
              </h1>
            </div>
            <DoodleSageCloud className="hidden h-12 w-14 shrink-0 sm:block" />
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 border-t border-dashed border-[#EBD8C3] pt-4 sm:grid-cols-4 dark:border-[#523E33]">
            <div className="rounded-2xl bg-[#C8E4E8]/40 p-3 dark:bg-[#6C909E]/20">
              <div className="font-mono text-2xl font-bold tabular-nums text-[#315462] dark:text-[#C8E4E8]">
                {metrics.vocabulary}
              </div>
              <div className="text-xs font-bold text-[#4E3629]/80 dark:text-[#D8BFA9]">Từ vựng</div>
            </div>
            <div className="rounded-2xl bg-[#FEE8DD]/80 p-3 dark:bg-[#F97940]/20">
              <div className="font-mono text-2xl font-bold tabular-nums text-[#B84A24] dark:text-[#FFC4A8]">
                {metrics.grammar}
              </div>
              <div className="text-xs font-bold text-[#4E3629]/80 dark:text-[#D8BFA9]">Ngữ pháp</div>
            </div>
            <div className="rounded-2xl bg-[#B2D0B5]/40 p-3 dark:bg-[#9FAF64]/20">
              <div className="font-mono text-2xl font-bold tabular-nums text-[#315236] dark:text-[#D4E69E]">
                {metrics.sentence}
              </div>
              <div className="text-xs font-bold text-[#4E3629]/80 dark:text-[#D8BFA9]">Câu đã lưu</div>
            </div>
            <div className="rounded-2xl bg-[#FFDB7B]/40 p-3 dark:bg-[#EAAF3E]/20">
              <div className="font-mono text-2xl font-bold tabular-nums text-[#734A08] dark:text-[#FFE099]">
                {metrics.masteredCount}/{metrics.total}
              </div>
              <div className="text-xs font-bold text-[#4E3629]/80 dark:text-[#D8BFA9]">
                Đã thuộc ({metrics.retentionRate}%)
              </div>
            </div>
          </div>
        </div>

        {/* Today's Review Callout */}
        <div className="relative flex flex-col justify-between overflow-hidden rounded-3xl border border-[#FBC9AE] bg-gradient-to-br from-[#FEE8DD] to-[#F9E5CC] p-5 shadow-[0_8px_28px_-12px_rgba(249,121,64,0.22)] dark:border-[#6B5142] dark:from-[#3D2C23] dark:to-[#2E231D]">
          <DoodleSparkle className="pointer-events-none absolute top-3 right-3 h-6 w-6 opacity-80" color="#FFB76D" />
          <div>
            <div className="text-xs font-extrabold text-[#B84A24] dark:text-[#FFB76D]">
              Ôn tập hôm nay
            </div>
            <div className="mt-1 flex items-baseline gap-1.5 text-[#4E3629] dark:text-[#FDF3E7]">
              <span className="font-mono text-3xl font-bold tabular-nums">{metrics.dueTotal}</span>
              <span className="text-base font-bold text-[#735343] dark:text-[#D8BFA9]">mục</span>
            </div>
            <div className="mt-2 space-y-0.5 text-xs font-semibold text-[#6B4F3E] dark:text-[#E8D4C2]">
              <div className="tabular-nums">{metrics.dueVocabulary} từ vựng cần ôn</div>
              <div className="tabular-nums">{metrics.dueGrammar} ngữ pháp cần ôn</div>
              <div className="tabular-nums">{metrics.dueSentence} câu cần luyện</div>
            </div>
            <div className="mt-3 border-t border-dashed border-[#D8B69B] pt-2.5 text-xs dark:border-[#6B5142]">
              <div className="flex items-center justify-between gap-2 text-[#4E3629] dark:text-[#FDF3E7]">
                <span className="inline-flex items-center gap-1 font-extrabold">
                  <Flame className="h-3.5 w-3.5 text-[#F97940] dark:text-[#FFB76D]" />
                  Chuỗi {streak.streakCount} ngày
                </span>
                <span className="font-mono tabular-nums text-[11px] font-bold text-[#735343] dark:text-[#D8BFA9]">
                  {streak.todayCount}/{streak.dailyGoal} hôm nay
                </span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#FFFFFF]/80 dark:bg-[#231A15]/70">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    streak.todayCount >= streak.dailyGoal
                      ? 'bg-[#9FAF64] dark:bg-[#B9D672]'
                      : 'bg-[#F97940] dark:bg-[#FFB76D]'
                  }`}
                  style={{
                    width: `${Math.min(100, Math.round((streak.todayCount / Math.max(1, streak.dailyGoal)) * 100))}%`,
                  }}
                />
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={archive.length === 0}
            onClick={() => onStartReview()}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#DD5A28] px-4 py-2.5 text-sm font-extrabold text-white shadow-[0_6px_16px_-6px_rgba(221,90,40,0.5)] transition-colors hover:bg-[#C74B1C] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#FFB76D] dark:text-[#2E1E14] dark:hover:bg-[#FFC785]"
          >
            <Play className="h-4 w-4" />
            {metrics.dueTotal > 0 ? 'Bắt đầu ôn tập' : 'Ôn tập tự do'}
          </button>
        </div>
      </div>

      {/* Pill Category Tabs */}
      <div
        role="tablist"
        aria-label="Lọc loại kiến thức"
        className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-3xl border border-[#EBD8C3] bg-[#F9E5CC]/55 p-1 sm:rounded-full dark:border-[#523E33] dark:bg-[#2E231D]"
      >
        {TAB_LABELS.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#FFFFFF] text-[#B84A24] shadow-[0_2px_8px_-2px_rgba(170,105,91,0.2)] dark:bg-[#523E33] dark:text-[#FFB76D]'
                  : 'text-[#735343] hover:text-[#4E3629] dark:text-[#D8BFA9] dark:hover:text-[#FDF3E7]'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Pill Filters Toolbar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#9A7A68]" />
          <label htmlFor="archive-search" className="sr-only">
            Tìm kiếm kiến thức đã lưu
          </label>
          <input
            id="archive-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm từ tiếng Hàn, nghĩa, chủ đề hoặc ghi chú..."
            className="w-full rounded-full border border-[#EBD8C3] bg-[#FFFDF9] py-2 pr-4 pl-10 text-sm font-medium text-[#4E3629] placeholder:text-[#9A7A68] focus:border-[#F97940] focus:outline-none dark:border-[#523E33] dark:bg-[#2E231D] dark:text-[#FDF3E7] dark:placeholder:text-[#A98D77]"
          />
        </div>

        <select
          aria-label="Lọc theo cấp độ TOPIK"
          value={topikFilter}
          onChange={(e) => setTopikFilter(e.target.value)}
          className="rounded-full border border-[#EBD8C3] bg-[#FFFDF9] px-3.5 py-2 text-xs font-bold text-[#5C412E] focus:border-[#F97940] focus:outline-none dark:border-[#523E33] dark:bg-[#2E231D] dark:text-[#E8D4C2]"
        >
          <option value="all">Tất cả TOPIK</option>
          {[1, 2, 3, 4, 5, 6].map((lvl) => (
            <option key={lvl} value={lvl}>
              TOPIK {lvl}
            </option>
          ))}
        </select>

        <select
          aria-label="Lọc theo trạng thái ghi nhớ"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-full border border-[#EBD8C3] bg-[#FFFDF9] px-3.5 py-2 text-xs font-bold text-[#5C412E] focus:border-[#F97940] focus:outline-none dark:border-[#523E33] dark:bg-[#2E231D] dark:text-[#E8D4C2]"
        >
          <option value="all">Mọi trạng thái</option>
          <option value="due">Đến hạn ôn tập</option>
          <option value="new">Mới lưu / Chưa thuộc</option>
          <option value="learning">Đang học</option>
          <option value="mastered">Đã thuộc</option>
        </select>

        <select
          aria-label="Sắp xếp danh sách"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'recent' | 'alpha' | 'due' | 'difficulty')}
          className="rounded-full border border-[#EBD8C3] bg-[#FFFDF9] px-3.5 py-2 text-xs font-bold text-[#5C412E] focus:border-[#F97940] focus:outline-none dark:border-[#523E33] dark:bg-[#2E231D] dark:text-[#E8D4C2]"
        >
          <option value="recent">Mới nhất</option>
          <option value="due">Cần ôn sớm nhất</option>
          <option value="alpha">Bảng chữ cái Hangul</option>
          <option value="difficulty">Độ khó cao nhất</option>
        </select>
      </div>

      {/* Archive List */}
      {filteredItems.length === 0 ? (
        <div className="rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-10 text-center shadow-[0_6px_24px_-10px_rgba(170,105,91,0.12)] dark:border-[#523E33] dark:bg-[#2E231D]">
          <DoodleBlobCluster className="mx-auto h-12 w-16" />
          <h3 className="mt-3 text-sm font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
            {archive.length === 0
              ? 'Kho lưu trữ đang trống'
              : 'Không tìm thấy mục nào khớp bộ lọc'}
          </h3>
          <p className="mt-1 text-xs font-medium text-[#735343] dark:text-[#D8BFA9]">
            {archive.length === 0
              ? 'Hãy phân tích một câu, từ vựng hoặc ngữ pháp rồi nhấn Lưu để bắt đầu xây dựng sổ tay học tập.'
              : 'Thử xóa từ khóa tìm kiếm hoặc chuyển sang tab khác nhé.'}
          </p>
          {archive.length === 0 && (
            <button
              type="button"
              onClick={onGoToAnalyzer}
              className="mt-4 rounded-full bg-[#DD5A28] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#C74B1C] dark:bg-[#FFB76D] dark:text-[#2E1E14]"
            >
              Bắt đầu phân tích ngay
            </button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-dashed divide-[#EBD8C3] overflow-hidden rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] shadow-[0_6px_24px_-10px_rgba(170,105,91,0.14)] dark:divide-[#523E33] dark:border-[#523E33] dark:bg-[#2E231D]">
          {filteredItems.map((item) => {
            const due = isDueForReview(item);
            return (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-3 p-4.5 transition-colors hover:bg-[#F9E5CC]/28 sm:flex-row sm:items-center dark:hover:bg-[#3A2C24]/60"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#735343] dark:text-[#D8BFA9]">
                    <span className={`rounded-full px-2.5 py-0.5 font-extrabold ${CATEGORY_BADGE_CLS[item.category]}`}>
                      {CATEGORY_SHORT_VI[item.category]}
                    </span>
                    <span className="tabular-nums font-bold">TOPIK {item.topikLevel}</span>
                    <span aria-hidden="true">·</span>
                    <span>{MASTERY_LABEL_VI[item.srs.mastery]}</span>
                    {item.importance === 3 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="rounded-full bg-[#FFCCCC]/55 px-2 py-0.5 font-bold text-[#832C22] dark:bg-[#E8755B]/25 dark:text-[#FFD2CC]">
                          Trọng tâm
                        </span>
                      </>
                    )}
                    {item.folder && item.folder !== 'Chung' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{item.folder}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className={due ? 'font-extrabold text-[#B84A24] dark:text-[#FFB76D]' : 'tabular-nums'}>
                      {due
                        ? 'Đến hạn ôn tập'
                        : (() => {
                            const remainingDays = (item.srs.nextReviewAt - Date.now()) / DAY_MS;
                            return `Ôn lại sau ${formatIntervalLabelVi(
                              remainingDays < 1 ? Math.max(0.05, remainingDays) : Math.round(remainingDays)
                            )}`;
                          })()}
                    </span>
                  </div>

                  <div className="mt-1.5 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenSavedItem(item)}
                      className="font-korean text-left text-base font-bold text-[#4E3629] hover:text-[#B84A24] hover:underline dark:text-[#FDF3E7] dark:hover:text-[#FFB76D]"
                    >
                      {item.korean}
                    </button>
                    <button
                      type="button"
                      onClick={() => speakKorean(item.korean, 'normal')}
                      aria-label={`Nghe ${item.korean}`}
                      className="rounded-full p-1 text-[#8C6B59] hover:bg-[#FEE8DD] hover:text-[#B84A24] dark:text-[#D8BFA9]"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <p className="mt-0.5 text-sm font-semibold text-[#5C412E] dark:text-[#E8D4C2]">
                    {item.meaningVi}
                  </p>
                  {item.notes && (
                    <p className="mt-1 text-xs text-[#8C6B59] dark:text-[#C9B09A]">
                      Ghi chú: {item.notes}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenSavedItem(item)}
                    className="rounded-full border border-[#EBD8C3] bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-bold text-[#5C412E] hover:bg-[#F9E5CC]/60 whitespace-nowrap dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#E8D4C2] dark:hover:bg-[#523E33]"
                  >
                    Mở
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartReview([item])}
                    className="rounded-full border border-[#F97940]/40 bg-[#FEE8DD]/80 px-3.5 py-1.5 text-xs font-extrabold text-[#B84A24] hover:bg-[#FBC9AE]/70 whitespace-nowrap dark:border-[#FFB76D]/40 dark:bg-[#3A2C24] dark:text-[#FFB76D]"
                  >
                    Ôn
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditItem(item)}
                    aria-label={`Sửa ${item.korean}`}
                    className="rounded-full p-2 text-[#8C6B59] hover:bg-[#FEE8DD]/70 hover:text-[#B84A24] dark:text-[#D8BFA9] dark:hover:text-[#FFB76D]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  {onViewHistory && (
                    <button
                      type="button"
                      onClick={() => onViewHistory(item)}
                      title={`Lịch sử phiên bản (v${item.currentVersion || 1})`}
                      aria-label={`Lịch sử phiên bản ${item.korean}`}
                      className="rounded-full p-2 text-[#8C6B59] hover:bg-[#C8E4E8]/60 hover:text-[#2D4F5C] dark:text-[#D8BFA9] dark:hover:bg-[#6C909E]/30 dark:hover:text-[#C8E4E8]"
                    >
                      <History className="h-3.5 w-3.5" />
                    </button>
                  )}

                  {confirmDeleteId === item.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteItem(item.id);
                          setConfirmDeleteId(null);
                        }}
                        className="rounded-full bg-[#C94A38] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#A83B28]"
                      >
                        Xóa
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-full px-2.5 py-1.5 text-xs font-bold text-[#735343] hover:bg-[#F9E5CC]/70 dark:text-[#D8BFA9]"
                      >
                        Hủy
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(item.id)}
                      aria-label={`Xóa ${item.korean}`}
                      className="rounded-full p-2 text-[#8C6B59] hover:bg-[#FFCCCC]/55 hover:text-[#A83B28] dark:text-[#D8BFA9]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
