import React, { useState } from 'react';
import { AlertTriangle, Plus, Trash2, X } from 'lucide-react';
import { ArchiveCategory, ArchiveItem, ExampleSentence } from '../types/hangul';
import {
  buildCanonicalKey,
  expectedSnapshotTypeForCategory,
  getActiveSnapshotTypes,
  sanitizeSnapshotsForCategory,
} from '../utils/archiveMatch';

interface EditArchiveModalProps {
  item: ArchiveItem;
  onClose: () => void;
  onSaveEdit: (updated: ArchiveItem) => Promise<void>;
}

const CATEGORY_LABELS: Record<ArchiveCategory, string> = {
  vocabulary: 'Từ vựng (Vocabulary)',
  grammar: 'Ngữ pháp (Grammar)',
  sentence: 'Câu hoàn chỉnh (Sentence)',
  phrase: 'Cụm từ & Thành ngữ (Phrase/Idiom)',
  comparison: 'So sánh (Comparison)',
};

export function EditArchiveModal({ item, onClose, onSaveEdit }: EditArchiveModalProps) {
  const [title, setTitle] = useState(item.title);
  const [korean, setKorean] = useState(item.korean);
  const [meaningVi, setMeaningVi] = useState(item.meaningVi);
  const [category, setCategory] = useState<ArchiveCategory>(item.category);
  const [topikLevel, setTopikLevel] = useState<number>(item.topikLevel || 1);
  const [folder, setFolder] = useState(item.folder || 'Chung');
  const [tagsText, setTagsText] = useState((item.tags || []).join(', '));
  const [importance, setImportance] = useState<1 | 2 | 3>(item.importance || 2);
  const [notes, setNotes] = useState(item.notes || '');
  const [examples, setExamples] = useState<ExampleSentence[]>(item.examples || []);
  const [confirmClearSnapshot, setConfirmClearSnapshot] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const activeSnapshots = getActiveSnapshotTypes(item);
  const targetSnapshotType = expectedSnapshotTypeForCategory(category);
  const categoryChanged = category !== item.category;
  const hasIncompatibleOnTarget = activeSnapshots.some((t) => t !== targetSnapshotType);
  const blockedByMismatch = categoryChanged && hasIncompatibleOnTarget && !confirmClearSnapshot;

  const handleUpdateExample = (idx: number, field: 'korean' | 'vietnamese', value: string) => {
    setExamples((prev) =>
      prev.map((ex, i) => (i === idx ? { ...ex, [field]: value } : ex))
    );
  };

  const handleAddExample = () => {
    if (examples.length >= 20) return;
    setExamples((prev) => [...prev, { korean: '', vietnamese: '' }]);
  };

  const handleRemoveExample = (idx: number) => {
    setExamples((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !korean.trim() || !meaningVi.trim() || blockedByMismatch) return;
    setSubmitting(true);
    try {
      const cleanedExamples = examples
        .map((ex) => ({
          ...ex,
          korean: ex.korean.trim(),
          vietnamese: ex.vietnamese.trim(),
        }))
        .filter((ex) => ex.korean.length > 0 || ex.vietnamese.length > 0);

      const cleanSnapshots = sanitizeSnapshotsForCategory(category, {
        wordSnapshot: item.wordSnapshot,
        grammarSnapshot: item.grammarSnapshot,
        sentenceSnapshot: item.sentenceSnapshot,
        comparisonSnapshot: item.comparisonSnapshot,
      });

      const nextKorean = korean.trim();
      const nextDictForm = item.dictionaryForm === item.korean ? nextKorean : (item.dictionaryForm || nextKorean);

      const updated: ArchiveItem = {
        ...item,
        title: title.trim(),
        korean: nextKorean,
        dictionaryForm: nextDictForm,
        canonicalKey: buildCanonicalKey(category, nextDictForm),
        meaningVi: meaningVi.trim(),
        category,
        topikLevel: Math.min(6, Math.max(1, Number(topikLevel) || 1)),
        folder: folder.trim() || 'Chung',
        tags: tagsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 20),
        importance,
        notes: notes.trim(),
        examples: cleanedExamples,
        ...cleanSnapshots,
        updatedAt: Date.now(),
      };
      await onSaveEdit(updated);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls =
    'w-full rounded-2xl border border-[#EBD8C3] bg-[#FFFBF5] px-3.5 py-2 text-sm font-medium text-[#4E3629] focus:border-[#F97940] focus:outline-none dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#FDF3E7]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#231A15]/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-archive-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-6 shadow-[0_18px_48px_-14px_rgba(78,54,41,0.3)] dark:border-[#523E33] dark:bg-[#2E231D]"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="edit-archive-title"
              className="text-lg font-extrabold text-[#4E3629] dark:text-[#FDF3E7]"
            >
              Chỉnh sửa mục đã lưu
            </h2>
            <p className="font-korean mt-1 text-xs font-medium text-[#735343] dark:text-[#D8BFA9]">
              Mọi thay đổi được lưu ngay trên thiết bị và đồng bộ lên tài khoản của bạn.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại chỉnh sửa"
            className="rounded-full p-1.5 text-[#8C6B59] hover:bg-[#FEE8DD]/70 dark:text-[#D8BFA9] dark:hover:bg-[#3A2C24]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5 text-sm">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-title" className="mb-1 block text-xs font-bold text-[#5C412E] dark:text-[#E8D4C2]">
                Tên hiển thị
              </label>
              <input
                id="edit-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className={`font-korean ${inputCls}`}
              />
            </div>

            <div>
              <label htmlFor="edit-korean" className="mb-1 block text-xs font-bold text-[#5C412E] dark:text-[#E8D4C2]">
                Nội dung tiếng Hàn
              </label>
              <input
                id="edit-korean"
                value={korean}
                onChange={(e) => setKorean(e.target.value)}
                required
                className={`font-korean ${inputCls}`}
              />
            </div>
          </div>

          <div>
            <label htmlFor="edit-meaning" className="mb-1 block text-xs font-bold text-[#5C412E] dark:text-[#E8D4C2]">
              Nghĩa tiếng Việt
            </label>
            <input
              id="edit-meaning"
              value={meaningVi}
              onChange={(e) => setMeaningVi(e.target.value)}
              required
              className={inputCls}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-category" className="mb-1 block text-xs font-bold text-[#5C412E] dark:text-[#E8D4C2]">
                Loại kiến thức
              </label>
              <select
                id="edit-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ArchiveCategory)}
                className={inputCls}
              >
                {(Object.keys(CATEGORY_LABELS) as ArchiveCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="edit-topik" className="mb-1 block text-xs font-bold text-[#5C412E] dark:text-[#E8D4C2]">
                Cấp độ TOPIK
              </label>
              <select
                id="edit-topik"
                value={topikLevel}
                onChange={(e) => setTopikLevel(Number(e.target.value))}
                className={inputCls}
              >
                {[1, 2, 3, 4, 5, 6].map((lvl) => (
                  <option key={lvl} value={lvl}>
                    TOPIK {lvl}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {hasIncompatibleOnTarget && (
            <div className="rounded-2xl border border-[#EAAF3E]/60 bg-[#FFDB7B]/30 p-3.5 text-xs dark:border-[#FFDB7B]/40 dark:bg-[#EAAF3E]/18">
              <div className="flex items-center gap-1.5 font-extrabold text-[#734A08] dark:text-[#FFE099]">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Cảnh báo: Bản phân tích chi tiết cũ không khớp với loại {CATEGORY_LABELS[category]}
              </div>
              <p className="mt-1 text-[#5C412E] dark:text-[#E8D4C2]">
                Bản ghi đang có snapshot loại <strong>{activeSnapshots.join(', ')}</strong>. Khi đổi sang{' '}
                <strong>{category}</strong>, snapshot không tương thích phải được gỡ bỏ (tiến độ ôn tập, thư mục và ghi chú vẫn được giữ nguyên).
              </p>
              {categoryChanged && (
                <label className="mt-2 flex items-center gap-2 font-bold text-[#4E3629] dark:text-[#FDF3E7]">
                  <input
                    type="checkbox"
                    checked={confirmClearSnapshot}
                    onChange={(e) => setConfirmClearSnapshot(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-[#DD5A28]"
                  />
                  Xác nhận gỡ bỏ snapshot cũ không tương thích để lưu
                </label>
              )}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-folder" className="mb-1 block text-xs font-bold text-[#5C412E] dark:text-[#E8D4C2]">
                Thư mục
              </label>
              <input
                id="edit-folder"
                value={folder}
                onChange={(e) => setFolder(e.target.value)}
                className={inputCls}
              />
            </div>

            <div>
              <label htmlFor="edit-tags" className="mb-1 block text-xs font-bold text-[#5C412E] dark:text-[#E8D4C2]">
                Thẻ (phân cách bằng dấu phẩy)
              </label>
              <input
                id="edit-tags"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="topik-1, giao-tiếp"
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <span className="mb-1 block text-xs font-bold text-[#5C412E] dark:text-[#E8D4C2]">
              Mức độ quan trọng
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {([1, 2, 3] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setImportance(lvl)}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition-colors ${
                    importance === lvl
                      ? 'border-[#F97940] bg-[#FEE8DD] text-[#B84A24] dark:border-[#FFB76D] dark:bg-[#523E33] dark:text-[#FFB76D]'
                      : 'border-[#EBD8C3] text-[#735343] hover:bg-[#F9E5CC]/55 dark:border-[#523E33] dark:text-[#D8BFA9]'
                  }`}
                >
                  {lvl === 1 ? 'Bình thường' : lvl === 2 ? 'Quan trọng' : 'Trọng tâm'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="edit-notes" className="mb-1 block text-xs font-bold text-[#5C412E] dark:text-[#E8D4C2]">
              Ghi chú cá nhân
            </label>
            <textarea
              id="edit-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Mẹo nhớ, cách dùng hoặc lưu ý ngữ cảnh..."
              className={inputCls}
            />
          </div>

          {/* Inline examples editor */}
          <div className="space-y-2 border-t border-dashed border-[#EBD8C3] pt-3 dark:border-[#523E33]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#5C412E] dark:text-[#E8D4C2]">
                Câu ví dụ ({examples.length})
              </span>
              <button
                type="button"
                onClick={handleAddExample}
                disabled={examples.length >= 20}
                className="inline-flex items-center gap-1 rounded-full bg-[#FEE8DD] px-3 py-1 text-xs font-bold text-[#B84A24] hover:bg-[#FBC9AE]/75 disabled:opacity-50 dark:bg-[#3A2C24] dark:text-[#FFB76D]"
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm ví dụ
              </button>
            </div>

            {examples.length === 0 ? (
              <p className="text-xs text-[#8C6B59] dark:text-[#C9B09A]">
                Chưa có câu ví dụ nào.
              </p>
            ) : (
              <div className="space-y-2">
                {examples.map((ex, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2 rounded-2xl border border-[#EBD8C3] bg-[#F9E5CC]/35 p-2.5 dark:border-[#523E33] dark:bg-[#3A2C24]"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <input
                        aria-label={`Câu ví dụ tiếng Hàn ${idx + 1}`}
                        value={ex.korean}
                        onChange={(e) => handleUpdateExample(idx, 'korean', e.target.value)}
                        placeholder="Câu tiếng Hàn..."
                        className="font-korean w-full rounded-xl border border-[#EBD8C3] bg-[#FFFDF9] px-3 py-1.5 text-xs text-[#4E3629] focus:border-[#F97940] focus:outline-none dark:border-[#523E33] dark:bg-[#2E231D] dark:text-[#FDF3E7]"
                      />
                      <input
                        aria-label={`Nghĩa câu ví dụ ${idx + 1}`}
                        value={ex.vietnamese}
                        onChange={(e) => handleUpdateExample(idx, 'vietnamese', e.target.value)}
                        placeholder="Nghĩa tiếng Việt..."
                        className="w-full rounded-xl border border-[#EBD8C3] bg-[#FFFDF9] px-3 py-1.5 text-xs text-[#4E3629] focus:border-[#F97940] focus:outline-none dark:border-[#523E33] dark:bg-[#2E231D] dark:text-[#FDF3E7]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveExample(idx)}
                      aria-label={`Xóa ví dụ ${idx + 1}`}
                      className="rounded-full p-1.5 text-[#8C6B59] hover:bg-[#FFCCCC]/60 hover:text-[#A83B28]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-dashed border-[#EBD8C3] pt-4 dark:border-[#523E33]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-[#EBD8C3] bg-[#FFFFFF] px-4 py-2 text-xs font-bold text-[#5C412E] hover:bg-[#F9E5CC]/60 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#E8D4C2]"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting || blockedByMismatch}
              className="rounded-full bg-[#DD5A28] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#C74B1C] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#FFB76D] dark:text-[#2E1E14]"
            >
              {submitting ? 'Đang cập nhật...' : 'Lưu thay đổi'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
