import React, { useMemo, useState } from 'react';
import { Check, Layers, X } from 'lucide-react';
import { ArchiveItem, SaveModalDraft } from '../types/hangul';
import {
  buildAutoArchiveItemFromDraft,
  findArchiveDuplicate,
} from '../utils/archiveMatch';
import { createInitialSRS } from '../utils/srs';

export interface BatchSaveSummary {
  savedCount: number;
  skippedCount: number;
  homonymCount: number;
}

interface BatchSaveModalProps {
  drafts: SaveModalDraft[];
  archive: ArchiveItem[];
  onClose: () => void;
  onBatchSave: (items: ArchiveItem[], summary: BatchSaveSummary) => Promise<void>;
  onHandleDuplicate?: (draft: SaveModalDraft) => void;
}

/**
 * Minimal batch save checklist:
 * - Lists knowledge items with checkboxes and status (Mới / Đã tồn tại / Khác nghĩa)
 * - Auto-selects ONLY new items; never silently overwrites duplicates
 * - Separate button on duplicates to open duplicate resolution dialog
 */
export function BatchSaveModal({
  drafts,
  archive,
  onClose,
  onBatchSave,
  onHandleDuplicate,
}: BatchSaveModalProps) {
  const rows = useMemo(() => {
    return drafts.map((draft, idx) => ({
      idx,
      draft,
      dup: findArchiveDuplicate(archive, {
        category: draft.category,
        dictionaryForm: draft.dictionaryForm || draft.korean,
        korean: draft.korean,
        meaningVi: draft.meaningVi,
        senseId: draft.senseId,
        examples: draft.examples,
      }),
    }));
  }, [archive, drafts]);

  const [selected, setSelected] = useState<Record<number, boolean>>(() =>
    rows.reduce(
      (acc, row) => {
        acc[row.idx] = row.dup.state === 'none';
        return acc;
      },
      {} as Record<number, boolean>
    )
  );
  const [submitting, setSubmitting] = useState(false);

  const newRows = useMemo(() => rows.filter((r) => r.dup.state === 'none'), [rows]);
  const selectedNewCount = useMemo(
    () => newRows.reduce((acc, r) => acc + (selected[r.idx] ? 1 : 0), 0),
    [newRows, selected]
  );

  const allNewSelected = newRows.length > 0 && selectedNewCount === newRows.length;

  const toggleAllNew = () => {
    const nextVal = !allNewSelected;
    setSelected((prev) => {
      const next = { ...prev };
      for (const r of newRows) next[r.idx] = nextVal;
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosen = newRows.filter((r) => selected[r.idx]);
    if (chosen.length === 0) return;

    setSubmitting(true);
    try {
      const now = Date.now();
      const items: ArchiveItem[] = chosen.map((r, offset) =>
        buildAutoArchiveItemFromDraft(r.draft, createInitialSRS(now + offset, true), {
          id: `arch-${now}-${offset}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: now + offset,
        })
      );
      const exactCount = rows.filter((r) => r.dup.state === 'exact').length;
      const homonymCount = rows.filter((r) => r.dup.state === 'homonym_possible').length;
      const unselectedNewCount = newRows.length - chosen.length;
      await onBatchSave(items, {
        savedCount: items.length,
        skippedCount: exactCount + unselectedNewCount,
        homonymCount,
      });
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
              className="flex items-center gap-2 text-base font-extrabold text-[#4E3629] dark:text-[#FDF3E7]"
            >
              <Layers className="h-5 w-5 text-[#B84A24] dark:text-[#FFB76D]" />
              Lưu hàng loạt ({newRows.length} mục mới / {rows.length})
            </h2>
            <p className="mt-1 text-xs font-medium text-[#735343] dark:text-[#D8BFA9]">
              Tự động phân loại thư mục, thẻ TOPIK và bỏ qua các mục đã tồn tại.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại lưu hàng loạt"
            className="rounded-full p-1.5 text-[#8C6B59] hover:bg-[#FEE8DD]/70 dark:text-[#D8BFA9] dark:hover:bg-[#3A2C24]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex shrink-0 items-center justify-between gap-3 px-6 pt-3 pb-2.5">
            <span className="text-xs font-bold text-[#6B4F3E] dark:text-[#E8D4C2]">
              Đã chọn: <strong className="text-[#4E3629] dark:text-[#FDF3E7]">{selectedNewCount}</strong> mục mới
            </span>
            {newRows.length > 0 && (
              <button
                type="button"
                onClick={toggleAllNew}
                className="shrink-0 rounded-full bg-[#FEE8DD] px-3 py-1 text-xs font-bold text-[#B84A24] hover:bg-[#FBC9AE]/75 dark:bg-[#3A2C24] dark:text-[#FFB76D]"
              >
                {allNewSelected ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
              </button>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-4">
            <div className="divide-y divide-dashed divide-[#EBD8C3] overflow-hidden rounded-2xl border border-[#EBD8C3] dark:divide-[#523E33] dark:border-[#523E33]">
              {rows.map(({ idx, draft: d, dup }) => {
                const isNew = dup.state === 'none';
                const checked = isNew && Boolean(selected[idx]);
                return (
                  <div
                    key={`${d.category}-${d.korean}-${idx}`}
                    className={`flex items-start gap-3 p-3.5 text-xs transition-colors ${
                      checked
                        ? 'bg-[#FEE8DD]/45 dark:bg-[#523E33]/50'
                        : isNew
                          ? 'hover:bg-[#F9E5CC]/25 dark:hover:bg-[#3A2C24]/50'
                          : 'bg-[#F9E5CC]/20 dark:bg-[#231A15]/40'
                    }`}
                  >
                    <label
                      className={`flex min-w-0 flex-1 items-start gap-3 ${
                        isNew ? 'cursor-pointer' : 'cursor-default'
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={!isNew}
                        checked={checked}
                        onChange={(e) =>
                          setSelected((prev) => ({ ...prev, [idx]: e.target.checked }))
                        }
                        className="sr-only"
                      />
                      <span
                        aria-hidden="true"
                        className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                          !isNew
                            ? 'border-[#D8B69B]/50 bg-[#EBD8C3]/40 dark:border-[#523E33] dark:bg-[#3A2C24]'
                            : checked
                              ? 'border-[#DD5A28] bg-[#DD5A28] text-white dark:border-[#FFB76D] dark:bg-[#FFB76D] dark:text-[#2E1E14]'
                              : 'border-[#D8B69B] bg-[#FFFFFF] dark:border-[#6B5142] dark:bg-[#2E231D]'
                        }`}
                      >
                        {checked && <Check className="h-3 w-3 stroke-[3]" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-korean text-sm font-bold text-[#4E3629] dark:text-[#FDF3E7]">
                            {d.dictionaryForm || d.korean}
                          </span>
                          <span className="rounded-full bg-[#F9E5CC]/70 px-2 py-0.5 text-[10px] font-bold text-[#B84A24] dark:bg-[#3A2C24] dark:text-[#FFB76D]">
                            {d.category === 'grammar' ? 'Ngữ pháp' : 'Từ vựng'}
                          </span>
                          {dup.state === 'none' && (
                            <span className="rounded-full bg-[#C8E4E8]/60 px-2 py-0.5 text-[10px] font-bold text-[#2D4F5C] dark:bg-[#6C909E]/25 dark:text-[#C8E4E8]">
                              Chưa tồn tại
                            </span>
                          )}
                          {dup.state === 'exact' && (
                            <span className="rounded-full bg-[#B2D0B5]/55 px-2 py-0.5 text-[10px] font-bold text-[#315236] dark:bg-[#9FAF64]/25 dark:text-[#D4E69E]">
                              Đã tồn tại
                            </span>
                          )}
                          {dup.state === 'homonym_possible' && (
                            <span className="rounded-full bg-[#FFDB7B]/60 px-2 py-0.5 text-[10px] font-bold text-[#734A08] dark:bg-[#EAAF3E]/25 dark:text-[#FFE099]">
                              Khác nghĩa
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[#6B4F3E] dark:text-[#E8D4C2]">{d.meaningVi}</p>
                      </div>
                    </label>

                    {!isNew && onHandleDuplicate && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onHandleDuplicate(d);
                        }}
                        className="shrink-0 rounded-full border border-[#EBD8C3] bg-[#FFFFFF] px-2.5 py-1 text-[11px] font-bold text-[#5C412E] hover:bg-[#F9E5CC]/60 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#E8D4C2]"
                      >
                        Xử lý
                      </button>
                    )}
                  </div>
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
              Đóng
            </button>
            <button
              type="submit"
              disabled={submitting || selectedNewCount === 0}
              className="rounded-full bg-[#DD5A28] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#C74B1C] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#FFB76D] dark:text-[#2E1E14]"
            >
              {submitting ? 'Đang lưu...' : `Lưu tất cả (${selectedNewCount})`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
