import React, { useMemo, useState } from 'react';
import { AlertCircle, BookmarkCheck, PlusCircle, X } from 'lucide-react';
import { ArchiveCategory, ArchiveItem, SaveModalDraft } from '../types/hangul';
import { buildCanonicalKey, findArchiveDuplicate } from '../utils/archiveMatch';
import { createInitialSRS } from '../utils/srs';

interface SaveKnowledgeModalProps {
  draft: SaveModalDraft;
  archive: ArchiveItem[];
  onClose: () => void;
  onSaveNew: (item: ArchiveItem) => Promise<void>;
  onAddExampleToExisting: (existingId: string, draft: SaveModalDraft, notes: string) => Promise<void>;
  onViewExisting: (item: ArchiveItem) => void;
}

const CATEGORY_LABELS: Record<ArchiveCategory, string> = {
  vocabulary: 'Từ vựng (Vocabulary)',
  grammar: 'Ngữ pháp (Grammar)',
  sentence: 'Câu hoàn chỉnh (Sentence)',
  phrase: 'Cụm từ & Thành ngữ (Phrase/Idiom)',
  comparison: 'So sánh (Comparison)',
};

export function SaveKnowledgeModal({
  draft,
  archive,
  onClose,
  onSaveNew,
  onAddExampleToExisting,
  onViewExisting,
}: SaveKnowledgeModalProps) {
  const [title, setTitle] = useState(draft.title);
  const [category, setCategory] = useState<ArchiveCategory>(draft.category);
  const [meaningVi, setMeaningVi] = useState(draft.meaningVi);
  const [folder, setFolder] = useState(
    draft.category === 'grammar'
      ? 'Ngữ pháp'
      : draft.category === 'sentence'
        ? 'Câu mẫu trọng tâm'
        : draft.category === 'comparison'
          ? 'So sánh ngữ pháp'
          : 'TOPIK Cơ bản'
  );
  const [tagsText, setTagsText] = useState(`topik-${draft.topikLevel}`);
  const [notes, setNotes] = useState('');
  const [importance, setImportance] = useState<1 | 2 | 3>(2);
  const [saveAsHomonym, setSaveAsHomonym] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const dupStatus = useMemo(
    () =>
      findArchiveDuplicate(archive, {
        category,
        dictionaryForm: draft.dictionaryForm || draft.korean,
        korean: draft.korean,
        meaningVi,
        examples: draft.examples,
      }),
    [archive, category, draft.dictionaryForm, draft.korean, draft.examples, meaningVi]
  );

  const handleConfirmSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !meaningVi.trim()) return;
    setSubmitting(true);
    try {
      const now = Date.now();
      const baseCanonical = buildCanonicalKey(category, draft.dictionaryForm || draft.korean);
      const item: ArchiveItem = {
        id: `arch-${now}-${Math.random().toString(36).slice(2, 7)}`,
        canonicalKey: saveAsHomonym ? `${baseCanonical}#sense-${now}` : baseCanonical,
        senseId: saveAsHomonym ? `sense-${now}` : undefined,
        category,
        title: title.trim(),
        korean: draft.korean,
        dictionaryForm: draft.dictionaryForm || draft.korean,
        meaningVi: meaningVi.trim(),
        meaningEn: draft.meaningEn,
        romanization: draft.romanization,
        pronunciation: draft.pronunciation,
        explanationVi: draft.explanationVi,
        topikLevel: draft.topikLevel || 1,
        topic: draft.topic || 'Chung',
        folder: folder.trim() || 'Chung',
        tags: tagsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        importance,
        notes: notes.trim(),
        examples: draft.examples,
        wordSnapshot: draft.wordSnapshot,
        grammarSnapshot: draft.grammarSnapshot,
        sentenceSnapshot: draft.sentenceSnapshot,
        comparisonSnapshot: draft.comparisonSnapshot,
        srs: createInitialSRS(now, true),
        createdAt: now,
        updatedAt: now,
      };
      await onSaveNew(item);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddExample = async () => {
    if (dupStatus.state !== 'exact') return;
    setSubmitting(true);
    try {
      await onAddExampleToExisting(dupStatus.existing.id, draft, notes.trim());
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
      aria-labelledby="save-modal-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-[#E2E6EC] bg-[#FFFFFF] p-6 shadow-2xl dark:border-[#243044] dark:bg-[#131A26]"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="save-modal-title"
              className="text-lg font-bold text-[#111827] dark:text-[#F3F4F6]"
            >
              Lưu kiến thức vào My Archive
            </h2>
            <p className="font-korean mt-1 text-sm text-[#525B6B] dark:text-[#94A3B8]">
              Dạng chuẩn: <strong className="text-[#111827] dark:text-[#F3F4F6]">{draft.dictionaryForm || draft.korean}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại lưu"
            className="rounded-lg p-1 text-[#525B6B] hover:bg-[#F3F4F6] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Duplicate detection banner */}
        {dupStatus.state === 'exact' && (
          <div className="mt-4 rounded-lg border border-[#16A34A]/30 bg-[#16A34A]/10 p-3.5 text-xs dark:border-[#4ADE80]/30 dark:bg-[#16A34A]/15">
            <div className="flex items-center gap-2 font-semibold text-[#15803D] dark:text-[#86EFAC]">
              <BookmarkCheck className="h-4 w-4 shrink-0" />
              Đã có trong Lưu trữ: {dupStatus.existing.korean}
            </div>
            <p className="mt-1 text-[#374151] dark:text-[#CBD5E1]">
              Nghĩa đã lưu: <strong>{dupStatus.existing.meaningVi}</strong>. Không tạo bản ghi trùng lặp để giữ kho lưu trữ sạch sẽ.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onViewExisting(dupStatus.existing);
                }}
                className="rounded-md border border-[#16A34A]/40 bg-[#FFFFFF] px-3 py-1.5 font-medium text-[#15803D] hover:bg-[#F0FDF4] dark:bg-[#0B0F17] dark:text-[#86EFAC]"
              >
                Xem nội dung đã lưu
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleAddExample}
                className="inline-flex items-center gap-1 rounded-md bg-[#15803D] px-3 py-1.5 font-medium text-white hover:bg-[#166534] disabled:opacity-60"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                Thêm ví dụ mới vào mục này
              </button>
            </div>
          </div>
        )}

        {dupStatus.state === 'homonym_possible' && (
          <div className="mt-4 rounded-lg border border-[#D97706]/30 bg-[#D97706]/10 p-3.5 text-xs dark:border-[#FBBF24]/30 dark:bg-[#D97706]/15">
            <div className="flex items-center gap-2 font-semibold text-[#B45309] dark:text-[#FCD34D]">
              <AlertCircle className="h-4 w-4 shrink-0" />
              Phát hiện từ đồng âm / cùng cách viết nhưng khác nghĩa
            </div>
            <p className="mt-1 text-[#374151] dark:text-[#CBD5E1]">
              Trong Archive đã có “{dupStatus.existing[0].meaningVi}”. Bạn có thể lưu thành mục nghĩa riêng.
            </p>
            <label className="mt-2 flex items-center gap-2 font-medium text-[#111827] dark:text-[#F3F4F6]">
              <input
                type="checkbox"
                checked={saveAsHomonym}
                onChange={(e) => setSaveAsHomonym(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-[#1E3A8A]"
              />
              Lưu thành mục nghĩa riêng (từ đồng âm)
            </label>
          </div>
        )}

        <form
          onSubmit={handleConfirmSave}
          className={`mt-4 space-y-3.5 text-sm transition-opacity ${
            dupStatus.state === 'exact' && !saveAsHomonym ? 'opacity-60' : ''
          }`}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="save-title" className="mb-1 block text-xs font-medium text-[#374151] dark:text-[#CBD5E1]">
                Tên kiến thức
              </label>
              <input
                id="save-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="font-korean w-full rounded-lg border border-[#E2E6EC] bg-[#FFFFFF] px-3 py-2 text-sm text-[#111827] focus:border-[#1E3A8A] focus:outline-none dark:border-[#243044] dark:bg-[#0B0F17] dark:text-[#F3F4F6]"
              />
            </div>

            <div>
              <label htmlFor="save-category" className="mb-1 block text-xs font-medium text-[#374151] dark:text-[#CBD5E1]">
                Loại dữ liệu
              </label>
              <select
                id="save-category"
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
          </div>

          <div>
            <label htmlFor="save-meaning" className="mb-1 block text-xs font-medium text-[#374151] dark:text-[#CBD5E1]">
              Nghĩa tiếng Việt
            </label>
            <input
              id="save-meaning"
              value={meaningVi}
              onChange={(e) => setMeaningVi(e.target.value)}
              required
              className="w-full rounded-lg border border-[#E2E6EC] bg-[#FFFFFF] px-3 py-2 text-sm text-[#111827] focus:border-[#1E3A8A] focus:outline-none dark:border-[#243044] dark:bg-[#0B0F17] dark:text-[#F3F4F6]"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="save-folder" className="mb-1 block text-xs font-medium text-[#374151] dark:text-[#CBD5E1]">
                Thư mục
              </label>
              <input
                id="save-folder"
                value={folder}
                onChange={(e) => setFolder(e.target.value)}
                className="w-full rounded-lg border border-[#E2E6EC] bg-[#FFFFFF] px-3 py-2 text-sm text-[#111827] focus:border-[#1E3A8A] focus:outline-none dark:border-[#243044] dark:bg-[#0B0F17] dark:text-[#F3F4F6]"
              />
            </div>

            <div>
              <label htmlFor="save-tags" className="mb-1 block text-xs font-medium text-[#374151] dark:text-[#CBD5E1]">
                Thẻ (phân cách bằng dấu phẩy)
              </label>
              <input
                id="save-tags"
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
            <label htmlFor="save-notes" className="mb-1 block text-xs font-medium text-[#374151] dark:text-[#CBD5E1]">
              Ghi chú cá nhân
            </label>
            <textarea
              id="save-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ví dụ: Mẹo nhớ, ngữ cảnh gặp câu này..."
              className="w-full rounded-lg border border-[#E2E6EC] bg-[#FFFFFF] px-3 py-2 text-sm text-[#111827] focus:border-[#1E3A8A] focus:outline-none dark:border-[#243044] dark:bg-[#0B0F17] dark:text-[#F3F4F6]"
            />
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
              disabled={submitting || (dupStatus.state === 'exact' && !saveAsHomonym)}
              className="rounded-lg bg-[#1E3A8A] px-5 py-2 text-xs font-medium text-white hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#2563EB] dark:hover:bg-[#3B82F6]"
            >
              {submitting ? 'Đang lưu...' : 'Lưu kiến thức'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
