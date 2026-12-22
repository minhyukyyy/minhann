import React, { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { ArchiveCategory, ArchiveItem, ExampleSentence } from '../types/hangul';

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
  const [submitting, setSubmitting] = useState(false);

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
    if (!title.trim() || !korean.trim() || !meaningVi.trim()) return;
    setSubmitting(true);
    try {
      const cleanedExamples = examples
        .map((ex) => ({
          ...ex,
          korean: ex.korean.trim(),
          vietnamese: ex.vietnamese.trim(),
        }))
        .filter((ex) => ex.korean.length > 0 || ex.vietnamese.length > 0);

      const updated: ArchiveItem = {
        ...item,
        title: title.trim(),
        korean: korean.trim(),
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
        updatedAt: Date.now(),
      };
      await onSaveEdit(updated);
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
      aria-labelledby="edit-archive-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-[#E2E6EC] bg-[#FFFFFF] p-6 shadow-2xl dark:border-[#243044] dark:bg-[#131A26]"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="edit-archive-title"
              className="text-lg font-bold text-[#111827] dark:text-[#F3F4F6]"
            >
              Chỉnh sửa mục đã lưu
            </h2>
            <p className="font-korean mt-1 text-xs text-[#525B6B] dark:text-[#94A3B8]">
              Mọi thay đổi được lưu ngay trên thiết bị và đồng bộ lên tài khoản của bạn.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại chỉnh sửa"
            className="rounded-lg p-1 text-[#525B6B] hover:bg-[#F3F4F6] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5 text-sm">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-title" className="mb-1 block text-xs font-medium text-[#374151] dark:text-[#CBD5E1]">
                Tên hiển thị
              </label>
              <input
                id="edit-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="font-korean w-full rounded-lg border border-[#E2E6EC] bg-[#FFFFFF] px-3 py-2 text-sm text-[#111827] focus:border-[#1E3A8A] focus:outline-none dark:border-[#243044] dark:bg-[#0B0F17] dark:text-[#F3F4F6]"
              />
            </div>

            <div>
              <label htmlFor="edit-korean" className="mb-1 block text-xs font-medium text-[#374151] dark:text-[#CBD5E1]">
                Nội dung tiếng Hàn
              </label>
              <input
                id="edit-korean"
                value={korean}
                onChange={(e) => setKorean(e.target.value)}
                required
                className="font-korean w-full rounded-lg border border-[#E2E6EC] bg-[#FFFFFF] px-3 py-2 text-sm text-[#111827] focus:border-[#1E3A8A] focus:outline-none dark:border-[#243044] dark:bg-[#0B0F17] dark:text-[#F3F4F6]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="edit-meaning" className="mb-1 block text-xs font-medium text-[#374151] dark:text-[#CBD5E1]">
              Nghĩa tiếng Việt
            </label>
            <input
              id="edit-meaning"
              value={meaningVi}
              onChange={(e) => setMeaningVi(e.target.value)}
              required
              className="w-full rounded-lg border border-[#E2E6EC] bg-[#FFFFFF] px-3 py-2 text-sm text-[#111827] focus:border-[#1E3A8A] focus:outline-none dark:border-[#243044] dark:bg-[#0B0F17] dark:text-[#F3F4F6]"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-category" className="mb-1 block text-xs font-medium text-[#374151] dark:text-[#CBD5E1]">
                Loại kiến thức
              </label>
              <select
                id="edit-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ArchiveCategory)}
                className="w-full rounded-lg border border-[#E2E6EC] bg-[#FFFFFF] px-3 py-2 text-sm text-[#111827] focus:border-[#1E3A8A] focus:outline-none dark:border-[#243044] dark:bg-[#0B0F17] dark:text-[#F3F4F6]"
              >
                {(Object.keys(CATEGORY_LABELS) as ArchiveCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="edit-topik" className="mb-1 block text-xs font-medium text-[#374151] dark:text-[#CBD5E1]">
                Cấp độ TOPIK
              </label>
              <select
                id="edit-topik"
                value={topikLevel}
                onChange={(e) => setTopikLevel(Number(e.target.value))}
                className="w-full rounded-lg border border-[#E2E6EC] bg-[#FFFFFF] px-3 py-2 text-sm text-[#111827] focus:border-[#1E3A8A] focus:outline-none dark:border-[#243044] dark:bg-[#0B0F17] dark:text-[#F3F4F6]"
              >
                {[1, 2, 3, 4, 5, 6].map((lvl) => (
                  <option key={lvl} value={lvl}>
                    TOPIK {lvl}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-folder" className="mb-1 block text-xs font-medium text-[#374151] dark:text-[#CBD5E1]">
                Thư mục
              </label>
              <input
                id="edit-folder"
                value={folder}
                onChange={(e) => setFolder(e.target.value)}
                className="w-full rounded-lg border border-[#E2E6EC] bg-[#FFFFFF] px-3 py-2 text-sm text-[#111827] focus:border-[#1E3A8A] focus:outline-none dark:border-[#243044] dark:bg-[#0B0F17] dark:text-[#F3F4F6]"
              />
            </div>

            <div>
              <label htmlFor="edit-tags" className="mb-1 block text-xs font-medium text-[#374151] dark:text-[#CBD5E1]">
                Thẻ (phân cách bằng dấu phẩy)
              </label>
              <input
                id="edit-tags"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="topik-1, giao-tiếp"
                className="w-full rounded-lg border border-[#E2E6EC] bg-[#FFFFFF] px-3 py-2 text-sm text-[#111827] focus:border-[#1E3A8A] focus:outline-none dark:border-[#243044] dark:bg-[#0B0F17] dark:text-[#F3F4F6]"
              />
            </div>
          </div>

          <div>
            <span className="mb-1 block text-xs font-medium text-[#374151] dark:text-[#CBD5E1]">
              Mức độ quan trọng
            </span>
            <div className="flex items-center gap-2">
              {([1, 2, 3] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setImportance(lvl)}
                  className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                    importance === lvl
                      ? 'border-[#1E3A8A] bg-[#1E3A8A]/10 text-[#1E3A8A] dark:border-[#60A5FA] dark:bg-[#60A5FA]/20 dark:text-[#93C5FD]'
                      : 'border-[#E2E6EC] text-[#525B6B] hover:bg-[#F3F4F6] dark:border-[#243044] dark:text-[#94A3B8]'
                  }`}
                >
                  {lvl === 1 ? 'Bình thường' : lvl === 2 ? 'Quan trọng' : 'Trọng tâm'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="edit-notes" className="mb-1 block text-xs font-medium text-[#374151] dark:text-[#CBD5E1]">
              Ghi chú cá nhân
            </label>
            <textarea
              id="edit-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Mẹo nhớ, cách dùng hoặc lưu ý ngữ cảnh..."
              className="w-full rounded-lg border border-[#E2E6EC] bg-[#FFFFFF] px-3 py-2 text-sm text-[#111827] focus:border-[#1E3A8A] focus:outline-none dark:border-[#243044] dark:bg-[#0B0F17] dark:text-[#F3F4F6]"
            />
          </div>

          {/* Inline examples editor */}
          <div className="space-y-2 border-t border-[#E2E6EC] pt-3 dark:border-[#243044]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#374151] dark:text-[#CBD5E1]">
                Câu ví dụ ({examples.length})
              </span>
              <button
                type="button"
                onClick={handleAddExample}
                disabled={examples.length >= 20}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#1E3A8A] hover:underline disabled:opacity-50 dark:text-[#60A5FA]"
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm ví dụ
              </button>
            </div>

            {examples.length === 0 ? (
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Chưa có câu ví dụ nào.
              </p>
            ) : (
              <div className="space-y-2">
                {examples.map((ex, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2 rounded-lg border border-[#E2E6EC] bg-[#F8F9FB] p-2.5 dark:border-[#243044] dark:bg-[#0B0F17]"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <input
                        aria-label={`Câu ví dụ tiếng Hàn ${idx + 1}`}
                        value={ex.korean}
                        onChange={(e) => handleUpdateExample(idx, 'korean', e.target.value)}
                        placeholder="Câu tiếng Hàn..."
                        className="font-korean w-full rounded border border-[#E2E6EC] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#111827] focus:border-[#1E3A8A] focus:outline-none dark:border-[#243044] dark:bg-[#131A26] dark:text-[#F3F4F6]"
                      />
                      <input
                        aria-label={`Nghĩa câu ví dụ ${idx + 1}`}
                        value={ex.vietnamese}
                        onChange={(e) => handleUpdateExample(idx, 'vietnamese', e.target.value)}
                        placeholder="Nghĩa tiếng Việt..."
                        className="w-full rounded border border-[#E2E6EC] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#111827] focus:border-[#1E3A8A] focus:outline-none dark:border-[#243044] dark:bg-[#131A26] dark:text-[#F3F4F6]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveExample(idx)}
                      aria-label={`Xóa ví dụ ${idx + 1}`}
                      className="rounded p-1.5 text-[#64748B] hover:bg-[#DC2626]/10 hover:text-[#DC2626]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#E2E6EC] pt-4 dark:border-[#243044]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#E2E6EC] px-4 py-2 text-xs font-medium text-[#374151] hover:bg-[#F3F4F6] dark:border-[#243044] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B]"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-[#1E3A8A] px-5 py-2 text-xs font-medium text-white hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#2563EB] dark:hover:bg-[#3B82F6]"
            >
              {submitting ? 'Đang cập nhật...' : 'Lưu thay đổi'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
