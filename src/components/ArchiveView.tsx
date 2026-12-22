import { useMemo, useState } from 'react';
import { BookOpen, Flame, Pencil, Play, Search, Trash2, Volume2 } from 'lucide-react';
import { ArchiveCategory, ArchiveItem, MasteryStatus } from '../types/hangul';
import { computeArchiveMetrics, DAY_MS, formatIntervalLabelVi, isDueForReview } from '../utils/srs';
import { StreakState } from '../utils/streak';
import { speakKorean } from '../utils/tts';

interface ArchiveViewProps {
  archive: ArchiveItem[];
  streak: StreakState;
  onStartReview: (items?: ArchiveItem[]) => void;
  onOpenSavedItem: (item: ArchiveItem) => void;
  onEditItem: (item: ArchiveItem) => void;
  onDeleteItem: (id: string) => void;
  onGoToAnalyzer: () => void;
}

type FilterTab = 'all' | ArchiveCategory;

const TAB_LABELS: { id: FilterTab; label: string }[] = [
  { id: 'all', label: 'All · Toàn bộ' },
  { id: 'vocabulary', label: 'Vocabulary · Từ vựng' },
  { id: 'grammar', label: 'Grammar · Ngữ pháp' },
  { id: 'sentence', label: 'Sentences · Câu' },
  { id: 'phrase', label: 'Phrases · Cụm từ' },
  { id: 'comparison', label: 'Comparisons · So sánh' },
];

const CATEGORY_SHORT_VI: Record<ArchiveCategory, string> = {
  vocabulary: 'Từ vựng',
  grammar: 'Ngữ pháp',
  sentence: 'Câu',
  phrase: 'Cụm từ',
  comparison: 'So sánh',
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
        <div className="rounded-xl border border-[#E2E6EC] bg-[#FFFFFF] p-5 lg:col-span-2 dark:border-[#243044] dark:bg-[#131A26]">
          <h1 className="text-xl font-bold text-[#111827] dark:text-[#F3F4F6]">
            Kho lưu trữ cá nhân (My Archive)
          </h1>
          <p className="mt-1 text-xs text-[#525B6B] dark:text-[#94A3B8]">
            Toàn bộ từ vựng, ngữ pháp, câu và phân tích được lưu trên thiết bị và tự động đồng bộ khi đăng nhập Google.
          </p>

          <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-[#E2E6EC] pt-4 sm:grid-cols-4 dark:border-[#243044]">
            <div>
              <div className="font-mono text-2xl font-bold tabular-nums text-[#111827] dark:text-[#F3F4F6]">
                {metrics.vocabulary}
              </div>
              <div className="text-xs text-[#525B6B] dark:text-[#94A3B8]">Từ vựng</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-bold tabular-nums text-[#111827] dark:text-[#F3F4F6]">
                {metrics.grammar}
              </div>
              <div className="text-xs text-[#525B6B] dark:text-[#94A3B8]">Ngữ pháp</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-bold tabular-nums text-[#111827] dark:text-[#F3F4F6]">
                {metrics.sentence}
              </div>
              <div className="text-xs text-[#525B6B] dark:text-[#94A3B8]">Câu đã lưu</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-bold tabular-nums text-[#111827] dark:text-[#F3F4F6]">
                {metrics.masteredCount}/{metrics.total}
              </div>
              <div className="text-xs text-[#525B6B] dark:text-[#94A3B8]">
                Đã thuộc ({metrics.retentionRate}%)
              </div>
            </div>
          </div>
        </div>

        {/* Today's Review Callout */}
        <div className="flex flex-col justify-between rounded-xl border border-[#1E3A8A]/25 bg-[#1E3A8A]/5 p-5 dark:border-[#60A5FA]/30 dark:bg-[#1E3A8A]/20">
          <div>
            <div className="text-xs font-semibold text-[#1E3A8A] dark:text-[#93C5FD]">
              Ôn tập hôm nay
            </div>
            <div className="mt-1 flex items-baseline gap-1.5 text-[#111827] dark:text-[#F3F4F6]">
              <span className="font-mono text-3xl font-bold tabular-nums">{metrics.dueTotal}</span>
              <span className="text-base font-medium text-[#525B6B] dark:text-[#94A3B8]">mục</span>
            </div>
            <div className="mt-2 space-y-0.5 text-xs text-[#374151] dark:text-[#CBD5E1]">
              <div className="tabular-nums">{metrics.dueVocabulary} từ vựng cần ôn</div>
              <div className="tabular-nums">{metrics.dueGrammar} ngữ pháp cần ôn</div>
              <div className="tabular-nums">{metrics.dueSentence} câu cần luyện</div>
            </div>
            <div className="mt-3 border-t border-[#1E3A8A]/15 pt-2.5 text-xs dark:border-[#60A5FA]/20">
              <div className="flex items-center justify-between gap-2 text-[#111827] dark:text-[#F3F4F6]">
                <span className="inline-flex items-center gap-1 font-medium">
                  <Flame className="h-3.5 w-3.5 text-[#D97706] dark:text-[#FBBF24]" />
                  Chuỗi {streak.streakCount} ngày
                </span>
                <span className="font-mono tabular-nums text-[11px] text-[#525B6B] dark:text-[#94A3B8]">
                  {streak.todayCount}/{streak.dailyGoal} hôm nay
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#FFFFFF]/80 dark:bg-[#0B0F17]/60">
                <div
                  className={`h-full transition-all duration-300 ${
                    streak.todayCount >= streak.dailyGoal
                      ? 'bg-[#16A34A] dark:bg-[#4ADE80]'
                      : 'bg-[#1E3A8A] dark:bg-[#60A5FA]'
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
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#2563EB] dark:hover:bg-[#3B82F6]"
          >
            <Play className="h-4 w-4" />
            {metrics.dueTotal > 0 ? 'Bắt đầu ôn tập' : 'Ôn tập tự do'}
          </button>
        </div>
      </div>

      {/* Category Tabs */}
      <div
        role="tablist"
        aria-label="Lọc loại kiến thức"
        className="flex flex-wrap items-center gap-1 rounded-lg bg-[#E9EDF2] p-1 dark:bg-[#131A26]"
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
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#FFFFFF] text-[#111827] shadow-sm dark:bg-[#1E293B] dark:text-[#F3F4F6]'
                  : 'text-[#525B6B] hover:text-[#111827] dark:text-[#94A3B8] dark:hover:text-[#F3F4F6]'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
          <label htmlFor="archive-search" className="sr-only">
            Tìm kiếm kiến thức đã lưu
          </label>
          <input
            id="archive-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm từ tiếng Hàn, nghĩa, chủ đề hoặc ghi chú..."
            className="w-full rounded-lg border border-[#E2E6EC] bg-[#FFFFFF] py-2 pr-3 pl-9 text-sm text-[#111827] focus:border-[#1E3A8A] focus:outline-none dark:border-[#243044] dark:bg-[#131A26] dark:text-[#F3F4F6]"
          />
        </div>

        <select
          aria-label="Lọc theo cấp độ TOPIK"
          value={topikFilter}
          onChange={(e) => setTopikFilter(e.target.value)}
          className="rounded-lg border border-[#E2E6EC] bg-[#FFFFFF] px-3 py-2 text-xs font-medium text-[#374151] dark:border-[#243044] dark:bg-[#131A26] dark:text-[#CBD5E1]"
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
          className="rounded-lg border border-[#E2E6EC] bg-[#FFFFFF] px-3 py-2 text-xs font-medium text-[#374151] dark:border-[#243044] dark:bg-[#131A26] dark:text-[#CBD5E1]"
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
          className="rounded-lg border border-[#E2E6EC] bg-[#FFFFFF] px-3 py-2 text-xs font-medium text-[#374151] dark:border-[#243044] dark:bg-[#131A26] dark:text-[#CBD5E1]"
        >
          <option value="recent">Mới nhất</option>
          <option value="due">Cần ôn sớm nhất</option>
          <option value="alpha">Bảng chữ cái Hangul</option>
          <option value="difficulty">Độ khó cao nhất</option>
        </select>
      </div>

      {/* Archive Table/List */}
      {filteredItems.length === 0 ? (
        <div className="rounded-xl border border-[#E2E6EC] bg-[#FFFFFF] p-10 text-center dark:border-[#243044] dark:bg-[#131A26]">
          <BookOpen className="mx-auto h-8 w-8 text-[#94A3B8]" />
          <h3 className="mt-3 text-sm font-semibold text-[#111827] dark:text-[#F3F4F6]">
            {archive.length === 0
              ? 'Kho lưu trữ đang trống'
              : 'Không tìm thấy mục nào khớp bộ lọc'}
          </h3>
          <p className="mt-1 text-xs text-[#525B6B] dark:text-[#94A3B8]">
            {archive.length === 0
              ? 'Hãy phân tích một câu, từ vựng hoặc ngữ pháp rồi nhấn Lưu để bắt đầu xây dựng dữ liệu học tập.'
              : 'Thử xóa từ khóa tìm kiếm hoặc chuyển sang tab khác.'}
          </p>
          {archive.length === 0 && (
            <button
              type="button"
              onClick={onGoToAnalyzer}
              className="mt-4 rounded-lg bg-[#1E3A8A] px-4 py-2 text-xs font-medium text-white hover:bg-[#1D4ED8]"
            >
              Chuyển sang AI Analyzer
            </button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-[#E2E6EC] overflow-hidden rounded-xl border border-[#E2E6EC] bg-[#FFFFFF] dark:divide-[#243044] dark:border-[#243044] dark:bg-[#131A26]">
          {filteredItems.map((item) => {
            const due = isDueForReview(item);
            return (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-3 p-4 transition-colors hover:bg-[#F8F9FB] sm:flex-row sm:items-center dark:hover:bg-[#1C2536]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#525B6B] dark:text-[#94A3B8]">
                    <span className="font-medium text-[#1E3A8A] dark:text-[#60A5FA]">
                      {CATEGORY_SHORT_VI[item.category]}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">TOPIK {item.topikLevel}</span>
                    <span aria-hidden="true">·</span>
                    <span>{MASTERY_LABEL_VI[item.srs.mastery]}</span>
                    {item.importance === 3 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-[#B91C1C] dark:text-[#FCA5A5]">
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
                    <span className={due ? 'font-medium text-[#B45309] dark:text-[#FCD34D]' : 'tabular-nums'}>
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

                  <div className="mt-1 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenSavedItem(item)}
                      className="font-korean text-left text-base font-semibold text-[#111827] hover:text-[#1E3A8A] hover:underline dark:text-[#F3F4F6] dark:hover:text-[#60A5FA]"
                    >
                      {item.korean}
                    </button>
                    <button
                      type="button"
                      onClick={() => speakKorean(item.korean, 'normal')}
                      aria-label={`Nghe ${item.korean}`}
                      className="text-[#64748B] hover:text-[#1E3A8A] dark:text-[#94A3B8]"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <p className="mt-0.5 text-sm text-[#374151] dark:text-[#CBD5E1]">{item.meaningVi}</p>
                  {item.notes && (
                    <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                      Ghi chú: {item.notes}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenSavedItem(item)}
                    className="rounded-lg border border-[#E2E6EC] px-3 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#FFFFFF] whitespace-nowrap dark:border-[#243044] dark:text-[#CBD5E1] dark:hover:bg-[#0B0F17]"
                  >
                    Mở
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartReview([item])}
                    className="rounded-lg border border-[#E2E6EC] px-3 py-1.5 text-xs font-medium text-[#1E3A8A] hover:bg-[#F3F4F6] whitespace-nowrap dark:border-[#243044] dark:text-[#60A5FA] dark:hover:bg-[#0B0F17]"
                  >
                    Ôn
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditItem(item)}
                    aria-label={`Sửa ${item.korean}`}
                    className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#1E3A8A]/10 hover:text-[#1E3A8A] dark:text-[#94A3B8] dark:hover:text-[#60A5FA]"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>

                  {confirmDeleteId === item.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteItem(item.id);
                          setConfirmDeleteId(null);
                        }}
                        className="rounded-md bg-[#DC2626] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#B91C1C]"
                      >
                        Xóa
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-md px-2 py-1.5 text-xs text-[#525B6B] hover:bg-[#E2E6EC] dark:text-[#94A3B8]"
                      >
                        Hủy
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(item.id)}
                      aria-label={`Xóa ${item.korean}`}
                      className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#DC2626]/10 hover:text-[#DC2626] dark:text-[#94A3B8]"
                    >
                      <Trash2 className="h-4 w-4" />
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
