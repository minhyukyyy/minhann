import React, { useMemo, useState } from 'react';
import { AlertCircle, BookmarkCheck, PlusCircle, RefreshCw, X } from 'lucide-react';
import { ArchiveCategory, ArchiveItem, SaveModalDraft } from '../types/hangul';
import {
  buildCanonicalKey,
  findArchiveDuplicate,
  sanitizeSnapshotsForCategory,
} from '../utils/archiveMatch';
import { createInitialSRS } from '../utils/srs';

interface SaveKnowledgeModalProps {
  draft: SaveModalDraft;
  archive: ArchiveItem[];
  onClose: () => void;
  onSaveNew: (item: ArchiveItem) => Promise<void>;
  onAddExampleToExisting: (existingId: string, draft: SaveModalDraft, notes: string) => Promise<void>;
  onUpdateExistingSnapshot?: (existingId: string, draft: SaveModalDraft, notes: string) => Promise<void>;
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
  onUpdateExistingSnapshot,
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
  const [examplePolicy, setExamplePolicy] = useState<'merge' | 'replace'>('merge');
  const [submitting, setSubmitting] = useState(false);

  const dupStatus = useMemo(
    () =>
      findArchiveDuplicate(archive, {
        category,
        dictionaryForm: draft.dictionaryForm || draft.korean,
        korean: draft.korean,
        meaningVi,
        senseId: saveAsHomonym ? undefined : draft.senseId,
        examples: draft.examples,
      }),
    [archive, category, draft.dictionaryForm, draft.korean, draft.examples, draft.senseId, meaningVi, saveAsHomonym]
  );

  const handleConfirmSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !meaningVi.trim()) return;
    setSubmitting(true);
    try {
      const now = Date.now();
      const baseCanonical = buildCanonicalKey(category, draft.dictionaryForm || draft.korean);
      const cleanSnapshots = sanitizeSnapshotsForCategory(category, {
        wordSnapshot: draft.wordSnapshot,
        grammarSnapshot: draft.grammarSnapshot,
        sentenceSnapshot: draft.sentenceSnapshot,
        comparisonSnapshot: draft.comparisonSnapshot,
      });
      const item: ArchiveItem = {
        id: `arch-${now}-${Math.random().toString(36).slice(2, 7)}`,
        canonicalKey: baseCanonical,
        senseId: saveAsHomonym ? `sense-${now}` : draft.senseId,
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
        ...cleanSnapshots,
        currentVersion: 1,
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

  const handleUpdateSnapshot = async () => {
    if (dupStatus.state !== 'exact' || !onUpdateExistingSnapshot) return;
    setSubmitting(true);
    try {
      await onUpdateExistingSnapshot(
        dupStatus.existing.id,
        {
          ...draft,
          title: title.trim() || draft.title,
          meaningVi: meaningVi.trim() || draft.meaningVi,
          category,
          examplePolicy,
        },
        notes.trim()
      );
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
      aria-labelledby="save-modal-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-6 shadow-[0_18px_48px_-14px_rgba(78,54,41,0.3)] dark:border-[#523E33] dark:bg-[#2E231D]"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="save-modal-title"
              className="text-lg font-extrabold text-[#4E3629] dark:text-[#FDF3E7]"
            >
              Lưu kiến thức vào Kho lưu trữ
            </h2>
            <p className="font-korean mt-1 text-sm text-[#735343] dark:text-[#D8BFA9]">
              Dạng chuẩn: <strong className="text-[#4E3629] dark:text-[#FDF3E7]">{draft.dictionaryForm || draft.korean}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại lưu"
            className="rounded-full p-1.5 text-[#8C6B59] hover:bg-[#FEE8DD]/70 dark:text-[#D8BFA9] dark:hover:bg-[#3A2C24]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Duplicate detection banner */}
        {dupStatus.state === 'exact' && (
          <div className="mt-4 rounded-2xl border border-[#9FAF64]/50 bg-[#B2D0B5]/35 p-3.5 text-xs dark:border-[#B2D0B5]/40 dark:bg-[#9FAF64]/20">
            <div className="flex items-center gap-2 font-extrabold text-[#315236] dark:text-[#D4E69E]">
              <BookmarkCheck className="h-4 w-4 shrink-0" />
              Đã có trong Lưu trữ: {dupStatus.existing.korean}
            </div>
            <p className="mt-1 text-[#4E3629] dark:text-[#E8D4C2]">
              Nghĩa đã lưu: <strong>{dupStatus.existing.meaningVi.replace(/\.+$/, '')}</strong>. Bạn có thể cập nhật đè bản phân tích chi tiết mới vào mục này (giữ nguyên tiến độ ôn tập, thư mục và ghi chú cũ) hoặc chỉ thêm ví dụ mới.
            </p>
            {onUpdateExistingSnapshot && (
              <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] font-bold text-[#4E3629] dark:text-[#E8D4C2]">
                <span>Ví dụ khi cập nhật:</span>
                <label className="inline-flex items-center gap-1">
                  <input
                    type="radio"
                    name="examplePolicy"
                    checked={examplePolicy === 'merge'}
                    onChange={() => setExamplePolicy('merge')}
                    className="accent-[#DD5A28]"
                  />
                  Gộp thêm ví dụ mới
                </label>
                <label className="inline-flex items-center gap-1">
                  <input
                    type="radio"
                    name="examplePolicy"
                    checked={examplePolicy === 'replace'}
                    onChange={() => setExamplePolicy('replace')}
                    className="accent-[#DD5A28]"
                  />
                  Thay bằng ví dụ mới
                </label>
              </div>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {onUpdateExistingSnapshot && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleUpdateSnapshot}
                  className="inline-flex items-center gap-1 rounded-full bg-[#DD5A28] px-3.5 py-1.5 font-extrabold text-white hover:bg-[#C74B1C] disabled:opacity-60 dark:bg-[#FFB76D] dark:text-[#2E1E14]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Cập nhật bản phân tích chi tiết
                </button>
              )}
              <button
                type="button"
                disabled={submitting}
                onClick={handleAddExample}
                className="inline-flex items-center gap-1 rounded-full bg-[#5F7334] px-3.5 py-1.5 font-bold text-white hover:bg-[#4E5F2A] disabled:opacity-60"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                Chỉ thêm ví dụ mới
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onViewExisting(dupStatus.existing);
                }}
                className="rounded-full border border-[#9FAF64]/60 bg-[#FFFFFF] px-3.5 py-1.5 font-bold text-[#315236] hover:bg-[#F4F8F2] dark:bg-[#2E231D] dark:text-[#D4E69E]"
              >
                Xem mục đã lưu
              </button>
            </div>
          </div>
        )}

        {dupStatus.state === 'homonym_possible' && (
          <div className="mt-4 rounded-2xl border border-[#EAAF3E]/50 bg-[#FFDB7B]/30 p-3.5 text-xs dark:border-[#FFDB7B]/40 dark:bg-[#EAAF3E]/18">
            <div className="flex items-center gap-2 font-extrabold text-[#734A08] dark:text-[#FFE099]">
              <AlertCircle className="h-4 w-4 shrink-0" />
              Phát hiện từ đồng âm / cùng cách viết nhưng khác nghĩa
            </div>
            <p className="mt-1 text-[#5C412E] dark:text-[#E8D4C2]">
              Trong kho đã có “{dupStatus.existing[0].meaningVi}”. Bạn có thể lưu thành mục nghĩa riêng.
            </p>
            <label className="mt-2 flex items-center gap-2 font-bold text-[#4E3629] dark:text-[#FDF3E7]">
              <input
                type="checkbox"
                checked={saveAsHomonym}
                onChange={(e) => setSaveAsHomonym(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-[#DD5A28]"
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
              <label htmlFor="save-title" className="mb-1 block text-xs font-bold text-[#5C412E] dark:text-[#E8D4C2]">
                Tên kiến thức
              </label>
              <input
                id="save-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className={`font-korean ${inputCls}`}
              />
            </div>

            <div>
              <label htmlFor="save-category" className="mb-1 block text-xs font-bold text-[#5C412E] dark:text-[#E8D4C2]">
                Loại dữ liệu
              </label>
              <select
                id="save-category"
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
          </div>

          <div>
            <label htmlFor="save-meaning" className="mb-1 block text-xs font-bold text-[#5C412E] dark:text-[#E8D4C2]">
              Nghĩa tiếng Việt
            </label>
            <input
              id="save-meaning"
              value={meaningVi}
              onChange={(e) => setMeaningVi(e.target.value)}
              required
              className={inputCls}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="save-folder" className="mb-1 block text-xs font-bold text-[#5C412E] dark:text-[#E8D4C2]">
                Thư mục
              </label>
              <input
                id="save-folder"
                value={folder}
                onChange={(e) => setFolder(e.target.value)}
                className={inputCls}
              />
            </div>

            <div>
              <label htmlFor="save-tags" className="mb-1 block text-xs font-bold text-[#5C412E] dark:text-[#E8D4C2]">
                Thẻ (phân cách bằng dấu phẩy)
              </label>
              <input
                id="save-tags"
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
            <label htmlFor="save-notes" className="mb-1 block text-xs font-bold text-[#5C412E] dark:text-[#E8D4C2]">
              Ghi chú cá nhân
            </label>
            <textarea
              id="save-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ví dụ: Mẹo nhớ, ngữ cảnh gặp câu này..."
              className={inputCls}
            />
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
              disabled={submitting || (dupStatus.state === 'exact' && !saveAsHomonym)}
              className="rounded-full bg-[#DD5A28] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#C74B1C] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#FFB76D] dark:text-[#2E1E14]"
            >
              {submitting ? 'Đang lưu...' : 'Lưu kiến thức'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
