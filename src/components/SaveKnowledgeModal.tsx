import { useState } from 'react';
import { AlertCircle, BookmarkCheck, Eye, PlusCircle, RefreshCw, X } from 'lucide-react';
import { ArchiveItem, SaveModalDraft } from '../types/hangul';
import { DuplicateStatus } from '../utils/archiveMatch';

interface SaveKnowledgeModalProps {
  draft: SaveModalDraft;
  duplicate: Exclude<DuplicateStatus, { state: 'none' }>;
  onClose: () => void;
  onSaveAsSeparateSense: (draft: SaveModalDraft) => Promise<void>;
  onAddExampleToExisting: (existingId: string, draft: SaveModalDraft) => Promise<void>;
  onUpdateExistingSnapshot: (existingId: string, draft: SaveModalDraft) => Promise<void>;
  onViewExisting: (item: ArchiveItem) => void;
}

/**
 * Compact duplicate/homonym-only dialog.
 * New items bypass this modal completely and save directly with auto-classified metadata.
 */
export function SaveKnowledgeModal({
  draft,
  duplicate,
  onClose,
  onSaveAsSeparateSense,
  onAddExampleToExisting,
  onUpdateExistingSnapshot,
  onViewExisting,
}: SaveKnowledgeModalProps) {
  const [submitting, setSubmitting] = useState(false);

  const runAction = async (fn: () => Promise<void>) => {
    setSubmitting(true);
    try {
      await fn();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  if (duplicate.state === 'exact') {
    const existing = duplicate.existing;
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#231A15]/45 p-4 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dup-modal-title"
        onClick={onClose}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-md rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-6 shadow-[0_18px_48px_-14px_rgba(78,54,41,0.3)] dark:border-[#523E33] dark:bg-[#2E231D]"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <BookmarkCheck className="h-5 w-5 shrink-0 text-[#5F7334] dark:text-[#D4E69E]" />
              <h2
                id="dup-modal-title"
                className="text-base font-extrabold text-[#4E3629] dark:text-[#FDF3E7]"
              >
                Kiến thức đã tồn tại
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="rounded-full p-1.5 text-[#8C6B59] hover:bg-[#FEE8DD]/70 dark:text-[#D8BFA9] dark:hover:bg-[#3A2C24]"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>

          <div className="mt-4 rounded-2xl border border-[#EBD8C3] bg-[#FFFBF5] p-3.5 text-sm dark:border-[#523E33] dark:bg-[#3A2C24]">
            <p className="font-korean text-lg font-bold text-[#4E3629] dark:text-[#FDF3E7]">
              {existing.dictionaryForm || existing.korean}
            </p>
            <p className="mt-1 text-xs font-medium text-[#6B4F3E] dark:text-[#E8D4C2]">
              Nghĩa hiện có: <strong className="text-[#4E3629] dark:text-[#FDF3E7]">{existing.meaningVi}</strong>
            </p>
            {draft.meaningVi && draft.meaningVi !== existing.meaningVi && (
              <p className="mt-1 text-xs font-medium text-[#315462] dark:text-[#C8E4E8]">
                Nghĩa mới: <strong>{draft.meaningVi}</strong>
              </p>
            )}
          </div>

          <p className="mt-3 text-[11px] leading-relaxed text-[#735343] dark:text-[#D8BFA9]">
            Khi cập nhật, hệ thống tự động gộp ví dụ mới (bỏ trùng lặp) và giữ nguyên SRS, thư mục, thẻ, mức độ quan trọng và ghi chú cá nhân.
          </p>

          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => runAction(() => onUpdateExistingSnapshot(existing.id, draft))}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#DD5A28] px-4 py-2.5 text-xs font-extrabold text-white transition-colors hover:bg-[#C74B1C] disabled:opacity-60 dark:bg-[#FFB76D] dark:text-[#2E1E14]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Cập nhật kiến thức đã lưu
            </button>
            <button
              type="button"
              disabled={submitting || !duplicate.hasNewExample}
              onClick={() => runAction(() => onAddExampleToExisting(existing.id, draft))}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-[#9FAF64]/60 bg-[#B2D0B5]/35 px-4 py-2.5 text-xs font-extrabold text-[#315236] transition-colors hover:bg-[#B2D0B5]/60 disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#B2D0B5]/40 dark:bg-[#9FAF64]/20 dark:text-[#D4E69E]"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              {duplicate.hasNewExample ? 'Chỉ thêm ví dụ mới' : 'Không có ví dụ mới để thêm'}
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                onClose();
                onViewExisting(existing);
              }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-[#EBD8C3] bg-[#FFFFFF] px-4 py-2.5 text-xs font-bold text-[#5C412E] hover:bg-[#F9E5CC]/60 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#E8D4C2]"
            >
              <Eye className="h-3.5 w-3.5" />
              Xem mục đã lưu
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="inline-flex w-full items-center justify-center rounded-full px-4 py-2 text-xs font-bold text-[#8C6B59] transition-colors hover:bg-[#FEE8DD]/60 disabled:opacity-50 dark:text-[#C9B09A] dark:hover:bg-[#3A2C24]"
            >
              Hủy
            </button>
          </div>
        </div>
      </div>
    );
  }

  // homonym_possible: same spelling/key, genuinely distinct meaning
  const firstExisting = duplicate.existing[0];
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#231A15]/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="homonym-modal-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-6 shadow-[0_18px_48px_-14px_rgba(78,54,41,0.3)] dark:border-[#523E33] dark:bg-[#2E231D]"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-5 w-5 shrink-0 text-[#C87B12] dark:text-[#FFE099]" />
            <h2
              id="homonym-modal-title"
              className="text-base font-extrabold text-[#4E3629] dark:text-[#FDF3E7]"
            >
              Cùng cách viết, khác nghĩa
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-full p-1.5 text-[#8C6B59] hover:bg-[#FEE8DD]/70 dark:text-[#D8BFA9] dark:hover:bg-[#3A2C24]"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <p className="font-korean mt-3 text-lg font-bold text-[#4E3629] dark:text-[#FDF3E7]">
          {draft.dictionaryForm || draft.korean}
        </p>

        <div className="mt-3 space-y-2 text-xs">
          <div className="rounded-2xl border border-[#EBD8C3] bg-[#FFFBF5] p-3 dark:border-[#523E33] dark:bg-[#3A2C24]">
            <span className="font-bold text-[#8C6B59] dark:text-[#C9B09A]">Nghĩa đã lưu</span>
            <p className="mt-0.5 font-semibold text-[#4E3629] dark:text-[#FDF3E7]">
              {duplicate.existing.map((e) => e.meaningVi).join(' · ')}
            </p>
          </div>
          <div className="rounded-2xl border border-[#EAAF3E]/50 bg-[#FFDB7B]/25 p-3 dark:border-[#FFDB7B]/40 dark:bg-[#EAAF3E]/15">
            <span className="font-bold text-[#734A08] dark:text-[#FFE099]">Nghĩa mới phát hiện</span>
            <p className="mt-0.5 font-semibold text-[#4E3629] dark:text-[#FDF3E7]">
              {draft.meaningVi}
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={() => runAction(() => onSaveAsSeparateSense(draft))}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#DD5A28] px-4 py-2.5 text-xs font-extrabold text-white hover:bg-[#C74B1C] disabled:opacity-60 dark:bg-[#FFB76D] dark:text-[#2E1E14]"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            Lưu thành nghĩa riêng
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => {
              onClose();
              onViewExisting(firstExisting);
            }}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-[#EBD8C3] bg-[#FFFFFF] px-4 py-2.5 text-xs font-bold text-[#5C412E] hover:bg-[#F9E5CC]/60 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#E8D4C2]"
          >
            <Eye className="h-3.5 w-3.5" />
            Xem mục đã lưu
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="inline-flex w-full items-center justify-center rounded-full px-4 py-2 text-xs font-bold text-[#8C6B59] transition-colors hover:bg-[#FEE8DD]/60 disabled:opacity-50 dark:text-[#C9B09A] dark:hover:bg-[#3A2C24]"
          >
            Hủy
          </button>
        </div>
      </div>
    </div>
  );
}
