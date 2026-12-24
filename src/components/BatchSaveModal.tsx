import React, { useMemo, useState } from 'react';
import { Check, Layers, X } from 'lucide-react';
import { ArchiveItem, SaveModalDraft } from '../types/hangul';
import { buildCanonicalKey, sanitizeSnapshotsForCategory } from '../utils/archiveMatch';
import { createInitialSRS } from '../utils/srs';

interface BatchSaveModalProps {
  drafts: SaveModalDraft[];
  onClose: () => void;
  onBatchSave: (items: ArchiveItem[]) => Promise<void>;
}

export function BatchSaveModal({ drafts, onClose, onBatchSave }: BatchSaveModalProps) {
  const [selected, setSelected] = useState<Record<number, boolean>>(() =>
    drafts.reduce(
      (acc, _d, idx) => {
        acc[idx] = true;
        return acc;
      },
      {} as Record<number, boolean>
    )
  );
  const [folder, setFolder] = useState('Học nhanh hàng ngày');
  const [submitting, setSubmitting] = useState(false);

  const selectedCount = useMemo(
    () => drafts.reduce((acc, _d, idx) => acc + (selected[idx] ? 1 : 0), 0),
    [drafts, selected]
  );

  const allSelected = selectedCount === drafts.length && drafts.length > 0;

  const toggleAll = () => {
    const nextVal = !allSelected;
    setSelected(
      drafts.reduce(
        (acc, _d, idx) => {
          acc[idx] = nextVal;
          return acc;
        },
        {} as Record<number, boolean>
      )
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosen = drafts.filter((_d, idx) => selected[idx]);
    if (chosen.length === 0) return;

    setSubmitting(true);
    try {
      const now = Date.now();
      const targetFolder = folder.trim() || 'Chung';
      const items: ArchiveItem[] = chosen.map((d, idx) => {
        const canonical = buildCanonicalKey(d.category, d.dictionaryForm || d.korean);
        const cleanSnapshots = sanitizeSnapshotsForCategory(d.category, {
          wordSnapshot: d.wordSnapshot,
          grammarSnapshot: d.grammarSnapshot,
          sentenceSnapshot: d.sentenceSnapshot,
          comparisonSnapshot: d.comparisonSnapshot,
        });
        return {
          id: `arch-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          canonicalKey: canonical,
          senseId: d.senseId,
          category: d.category,
          title: d.title,
          korean: d.korean,
          dictionaryForm: d.dictionaryForm || d.korean,
          meaningVi: d.meaningVi,
          meaningEn: d.meaningEn,
          romanization: d.romanization,
          pronunciation: d.pronunciation,
          explanationVi: d.explanationVi,
          topikLevel: d.topikLevel || 1,
          topic: d.topic || 'Chung',
          folder: targetFolder,
          tags: [`topik-${d.topikLevel || 1}`],
          importance: 2,
          notes: '',
          examples: d.examples,
          ...cleanSnapshots,
          currentVersion: 1,
          srs: createInitialSRS(now + idx, true),
          createdAt: now + idx,
          updatedAt: now + idx,
        };
      });
      await onBatchSave(items);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#231A15]/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="batch-save-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] shadow-[0_18px_48px_-14px_rgba(78,54,41,0.3)] dark:border-[#523E33] dark:bg-[#2E231D]"
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-dashed border-[#EBD8C3] px-6 py-4 dark:border-[#523E33]">
          <div>
            <h2
              id="batch-save-title"
              className="flex items-center gap-2 text-lg font-extrabold text-[#4E3629] dark:text-[#FDF3E7]"
            >
              <Layers className="h-5 w-5 text-[#B84A24] dark:text-[#FFB76D]" />
              Lưu nhanh hàng loạt ({drafts.length})
            </h2>
            <p className="mt-1 text-xs font-medium text-[#735343] dark:text-[#D8BFA9]">
              Chỉ liệt kê các từ vựng và mẫu ngữ pháp chưa có trong Kho lưu trữ.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại lưu nhanh"
            className="rounded-full p-1.5 text-[#8C6B59] hover:bg-[#FEE8DD]/70 dark:text-[#D8BFA9] dark:hover:bg-[#3A2C24]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex shrink-0 items-center justify-between gap-3 px-6 pt-4 pb-3">
            <div className="min-w-0 flex-1">
              <label
                htmlFor="batch-folder"
                className="mb-1 block text-xs font-bold text-[#5C412E] dark:text-[#E8D4C2]"
              >
                Lưu vào thư mục
              </label>
              <input
                id="batch-folder"
                value={folder}
                onChange={(e) => setFolder(e.target.value)}
                placeholder="Học nhanh hàng ngày"
                className="w-full rounded-full border border-[#EBD8C3] bg-[#FFFBF5] px-4 py-1.5 text-sm font-medium text-[#4E3629] focus:border-[#F97940] focus:outline-none dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#FDF3E7]"
              />
            </div>
            <button
              type="button"
              onClick={toggleAll}
              className="mt-5 shrink-0 rounded-full bg-[#FEE8DD] px-3 py-1.5 text-xs font-bold text-[#B84A24] hover:bg-[#FBC9AE]/75 dark:bg-[#3A2C24] dark:text-[#FFB76D]"
            >
              {allSelected ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-4">
            <div className="divide-y divide-dashed divide-[#EBD8C3] overflow-hidden rounded-2xl border border-[#EBD8C3] dark:divide-[#523E33] dark:border-[#523E33]">
              {drafts.map((d, idx) => {
                const checked = Boolean(selected[idx]);
                return (
                  <label
                    key={`${d.category}-${d.korean}-${idx}`}
                    className={`flex cursor-pointer items-start gap-3 p-3.5 text-xs transition-colors ${
                      checked
                        ? 'bg-[#FEE8DD]/45 dark:bg-[#523E33]/50'
                        : 'hover:bg-[#F9E5CC]/25 dark:hover:bg-[#3A2C24]/50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setSelected((prev) => ({ ...prev, [idx]: e.target.checked }))
                      }
                      className="sr-only"
                    />
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                        checked
                          ? 'border-[#DD5A28] bg-[#DD5A28] text-white dark:border-[#FFB76D] dark:bg-[#FFB76D] dark:text-[#2E1E14]'
                          : 'border-[#D8B69B] bg-[#FFFFFF] dark:border-[#6B5142] dark:bg-[#2E231D]'
                      }`}
                    >
                      {checked && <Check className="h-3 w-3 stroke-[3]" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-korean text-sm font-bold text-[#4E3629] dark:text-[#FDF3E7]">
                          {d.dictionaryForm || d.korean}
                        </span>
                        <span className="rounded-full bg-[#F9E5CC]/70 px-2 py-0.5 text-[10px] font-bold text-[#B84A24] dark:bg-[#3A2C24] dark:text-[#FFB76D]">
                          {d.category === 'grammar' ? 'Ngữ pháp' : 'Từ vựng'}
                        </span>
                        <span className="tabular-nums font-semibold text-[#8C6B59] dark:text-[#C9B09A]">
                          TOPIK {d.topikLevel || 1}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[#6B4F3E] dark:text-[#E8D4C2]">{d.meaningVi}</p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-dashed border-[#EBD8C3] bg-[#FFFDF9] px-6 py-3.5 dark:border-[#523E33] dark:bg-[#2E231D]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-[#EBD8C3] bg-[#FFFFFF] px-4 py-2 text-xs font-bold text-[#5C412E] hover:bg-[#F9E5CC]/60 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#E8D4C2]"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting || selectedCount === 0}
              className="rounded-full bg-[#DD5A28] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#C74B1C] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#FFB76D] dark:text-[#2E1E14]"
            >
              {submitting ? 'Đang lưu...' : `Lưu ${selectedCount} mục mới`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
