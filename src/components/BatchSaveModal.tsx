import React, { useMemo, useState } from 'react';
import { Check, Layers, X } from 'lucide-react';
import { ArchiveItem, SaveModalDraft } from '../types/hangul';
import { buildCanonicalKey } from '../utils/archiveMatch';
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
        return {
          id: `arch-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          canonicalKey: canonical,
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
          wordSnapshot: d.wordSnapshot,
          grammarSnapshot: d.grammarSnapshot,
          sentenceSnapshot: d.sentenceSnapshot,
          comparisonSnapshot: d.comparisonSnapshot,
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0F17]/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="batch-save-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-[#E2E6EC] bg-[#FFFFFF] shadow-2xl dark:border-[#243044] dark:bg-[#131A26]"
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#E2E6EC] px-6 py-4 dark:border-[#243044]">
          <div>
            <h2
              id="batch-save-title"
              className="flex items-center gap-2 text-lg font-bold text-[#111827] dark:text-[#F3F4F6]"
            >
              <Layers className="h-5 w-5 text-[#1E3A8A] dark:text-[#60A5FA]" />
              Lưu nhanh hàng loạt ({drafts.length})
            </h2>
            <p className="mt-1 text-xs text-[#525B6B] dark:text-[#94A3B8]">
              Chỉ liệt kê các từ vựng và mẫu ngữ pháp chưa có trong Kho lưu trữ.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại lưu nhanh"
            className="rounded-lg p-1 text-[#525B6B] hover:bg-[#F3F4F6] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex shrink-0 items-center justify-between gap-3 px-6 pt-4 pb-3">
            <div className="min-w-0 flex-1">
              <label
                htmlFor="batch-folder"
                className="mb-1 block text-xs font-medium text-[#374151] dark:text-[#CBD5E1]"
              >
                Lưu vào thư mục
              </label>
              <input
                id="batch-folder"
                value={folder}
                onChange={(e) => setFolder(e.target.value)}
                placeholder="Học nhanh hàng ngày"
                className="w-full rounded-lg border border-[#E2E6EC] bg-[#FFFFFF] px-3 py-1.5 text-sm text-[#111827] focus:border-[#1E3A8A] focus:outline-none dark:border-[#243044] dark:bg-[#0B0F17] dark:text-[#F3F4F6]"
              />
            </div>
            <button
              type="button"
              onClick={toggleAll}
              className="mt-5 shrink-0 text-xs font-medium text-[#1E3A8A] hover:underline dark:text-[#60A5FA]"
            >
              {allSelected ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-4">
            <div className="divide-y divide-[#E2E6EC] overflow-hidden rounded-lg border border-[#E2E6EC] dark:divide-[#243044] dark:border-[#243044]">
              {drafts.map((d, idx) => {
                const checked = Boolean(selected[idx]);
                return (
                  <label
                    key={`${d.category}-${d.korean}-${idx}`}
                    className={`flex cursor-pointer items-start gap-3 p-3 text-xs transition-colors ${
                      checked
                        ? 'bg-[#1E3A8A]/[0.04] dark:bg-[#60A5FA]/10'
                        : 'hover:bg-[#F8F9FB] dark:hover:bg-[#1C2536]'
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
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                        checked
                          ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white dark:border-[#60A5FA] dark:bg-[#2563EB]'
                          : 'border-[#CBD5E1] bg-[#FFFFFF] dark:border-[#475569] dark:bg-[#0B0F17]'
                      }`}
                    >
                      {checked && <Check className="h-3 w-3 stroke-[3]" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-korean text-sm font-semibold text-[#111827] dark:text-[#F3F4F6]">
                          {d.dictionaryForm || d.korean}
                        </span>
                        <span className="text-[11px] font-medium text-[#1E3A8A] dark:text-[#60A5FA]">
                          {d.category === 'grammar' ? 'Ngữ pháp' : 'Từ vựng'}
                        </span>
                        <span className="tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                          TOPIK {d.topikLevel || 1}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[#374151] dark:text-[#CBD5E1]">{d.meaningVi}</p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[#E2E6EC] bg-[#FFFFFF] px-6 py-3.5 dark:border-[#243044] dark:bg-[#131A26]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#E2E6EC] px-4 py-2 text-xs font-medium text-[#374151] hover:bg-[#F3F4F6] dark:border-[#243044] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B]"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting || selectedCount === 0}
              className="rounded-lg bg-[#1E3A8A] px-5 py-2 text-xs font-medium text-white hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#2563EB] dark:hover:bg-[#3B82F6]"
            >
              {submitting ? 'Đang lưu...' : `Lưu ${selectedCount} mục mới`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
