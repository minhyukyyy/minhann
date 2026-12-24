import { useEffect, useState } from 'react';
import { History, RotateCcw, X } from 'lucide-react';
import { ArchiveItem, ArchiveRevision } from '../types/hangul';
import { getRevisionsForItem } from '../utils/archiveDb';

interface RevisionHistoryModalProps {
  item: ArchiveItem;
  onClose: () => void;
  onRestore: (itemId: string, revision: ArchiveRevision) => Promise<void>;
}

const SOURCE_LABEL_VI: Record<ArchiveRevision['source'], string> = {
  ai_structural: 'Phân tích cấu trúc (Tầng 1)',
  ai_deep: 'Phân tích sâu (Tầng 2)',
  manual_edit: 'Sửa thủ công',
  restore: 'Khôi phục phiên bản',
  import: 'Nhập sao lưu',
};

function formatRevisionTime(ts: number): string {
  try {
    return new Date(ts).toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function getRevisionSnapshotLabel(rev: ArchiveRevision): string {
  if (rev.wordSnapshot) return 'Snapshot từ vựng';
  if (rev.grammarSnapshot) return 'Snapshot ngữ pháp';
  if (rev.sentenceSnapshot) return 'Snapshot câu';
  if (rev.comparisonSnapshot) return 'Snapshot so sánh';
  return 'Không có snapshot';
}

export function RevisionHistoryModal({
  item,
  onClose,
  onRestore,
}: RevisionHistoryModalProps) {
  const [revisions, setRevisions] = useState<ArchiveRevision[]>([]);
  const [loading, setLoading] = useState(true);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    getRevisionsForItem(item.id)
      .then((list) => {
        if (!active) return;
        setRevisions(list);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [item.id, item.currentVersion, item.updatedAt]);

  const handleRestoreClick = async (rev: ArchiveRevision) => {
    setRestoringId(rev.revisionId);
    try {
      await onRestore(item.id, rev);
      onClose();
    } finally {
      setRestoringId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#231A15]/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Lịch sử phiên bản kiến thức"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] shadow-2xl dark:border-[#523E33] dark:bg-[#2E231D]"
      >
        <div className="flex items-start justify-between gap-3 border-b border-dashed border-[#EBD8C3] px-5 py-4 dark:border-[#523E33]">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#B84A24] dark:text-[#FFB76D]">
              <History className="h-3.5 w-3.5" />
              Lịch sử phiên bản · v{item.currentVersion || 1}
            </div>
            <h2 className="font-korean mt-1 text-lg font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
              {item.korean}
            </h2>
            <p className="mt-0.5 text-xs text-[#735343] dark:text-[#D8BFA9]">
              Khôi phục phiên bản cũ sẽ giữ nguyên tiến độ SRS, thư mục, thẻ và ghi chú cá nhân.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng lịch sử phiên bản"
            className="rounded-full p-1.5 text-[#8C6B59] hover:bg-[#FEE8DD]/70 dark:text-[#D8BFA9] dark:hover:bg-[#3A2C24]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {loading ? (
            <p className="py-10 text-center text-xs font-semibold text-[#8C6B59] dark:text-[#C9B09A]">
              Đang tải lịch sử phiên bản...
            </p>
          ) : revisions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#EBD8C3] bg-[#FFFBF5] p-6 text-center text-xs text-[#735343] dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#D8BFA9]">
              Chưa có phiên bản cũ nào được lưu cho mục này. Khi bạn cập nhật, sửa thủ công hoặc
              phân tích lại kiến thức, bản cũ sẽ tự động được giữ lại tại đây.
            </div>
          ) : (
            <div className="space-y-3">
              {revisions.map((rev, idx) => {
                const isLatest = idx === 0 && rev.revisionId === item.lastRevisionId;
                return (
                  <div
                    key={rev.revisionId}
                    className={`rounded-2xl border p-4 text-xs transition-colors ${
                      isLatest
                        ? 'border-[#9FAF64]/60 bg-[#B2D0B5]/22 dark:border-[#B9D672]/45 dark:bg-[#9FAF64]/15'
                        : 'border-[#EBD8C3] bg-[#FFFBF5] dark:border-[#523E33] dark:bg-[#3A2C24]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-[#FEE8DD] px-2.5 py-0.5 font-mono text-[11px] font-extrabold text-[#B84A24] dark:bg-[#2E231D] dark:text-[#FFB76D]">
                          v{rev.version}
                        </span>
                        <span className="font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
                          {SOURCE_LABEL_VI[rev.source] || rev.source}
                        </span>
                        {isLatest && (
                          <span className="rounded-full bg-[#B2D0B5]/60 px-2 py-0.5 text-[10px] font-extrabold text-[#315236] dark:bg-[#9FAF64]/30 dark:text-[#D4E69E]">
                            Mới nhất
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-[11px] text-[#8C6B59] dark:text-[#C9B09A]">
                        {formatRevisionTime(rev.analyzedAt)}
                      </span>
                    </div>

                    {(rev.reason || rev.changeNote) && (
                      <p className="mt-1.5 text-[11px] font-semibold text-[#735343] dark:text-[#D8BFA9]">
                        {rev.reason}
                        {rev.changeNote ? ` · ${rev.changeNote}` : ''}
                      </p>
                    )}

                    <div className="mt-2.5 space-y-1 rounded-xl bg-[#FFFDF9]/85 p-3 dark:bg-[#2E231D]/85">
                      <div className="font-korean text-sm font-bold text-[#4E3629] dark:text-[#FDF3E7]">
                        {rev.korean}
                      </div>
                      <div className="font-bold text-[#5C412E] dark:text-[#E8D4C2]">
                        {rev.meaningVi}
                      </div>
                      {rev.explanationVi && (
                        <p className="line-clamp-3 text-[11px] leading-relaxed text-[#735343] dark:text-[#D8BFA9]">
                          {rev.explanationVi}
                        </p>
                      )}
                      <div className="pt-1 text-[10px] font-semibold text-[#8C6B59] dark:text-[#C9B09A]">
                        Loại: {rev.category} · {rev.examples.length} ví dụ ·{' '}
                        {getRevisionSnapshotLabel(rev)}
                      </div>
                    </div>

                    {!isLatest && (
                      <div className="mt-3 flex justify-end">
                        <button
                          type="button"
                          disabled={restoringId !== null}
                          onClick={() => void handleRestoreClick(rev)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#ADCCD1] bg-[#C8E4E8]/45 px-3.5 py-1.5 text-xs font-extrabold text-[#2D4F5C] hover:bg-[#C8E4E8]/85 disabled:opacity-60 dark:border-[#6C909E]/55 dark:bg-[#6C909E]/25 dark:text-[#C8E4E8]"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          {restoringId === rev.revisionId
                            ? 'Đang khôi phục...'
                            : 'Khôi phục phiên bản này'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
