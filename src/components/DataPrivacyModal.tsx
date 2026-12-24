import React, { useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { Cloud, Download, LogIn, LogOut, ShieldAlert, ShieldCheck, Trash2, Upload, X } from 'lucide-react';
import { ArchiveAuditReport, ArchiveItem } from '../types/hangul';
import { auditArchiveIntegrity } from '../utils/archiveMatch';
import {
  clearAllPersonalData,
  exportBackupPayload,
  importBackupPayload,
} from '../utils/archiveDb';

interface DataPrivacyModalProps {
  archive: ArchiveItem[];
  archiveCount: number;
  user: User | null;
  localUnsyncedCount: number;
  isSyncing: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onPushLocalToCloud: () => Promise<void>;
  onClose: () => void;
  onArchiveReplaced: (next: ArchiveItem[]) => void;
}

export function DataPrivacyModal({
  archive,
  archiveCount,
  user,
  localUnsyncedCount,
  isSyncing,
  onSignIn,
  onSignOut,
  onPushLocalToCloud,
  onClose,
  onArchiveReplaced,
}: DataPrivacyModalProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [auditReport, setAuditReport] = useState<ArchiveAuditReport | null>(null);

  const handleRunAudit = () => {
    setAuditReport(auditArchiveIntegrity(archive));
  };

  const handleExport = async () => {
    setErrorMsg(null);
    try {
      const payload = await exportBackupPayload();
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `minhann-backup-v2-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setStatusMsg(
        `Đã xuất ${payload.archive.length} mục, ${payload.revisions?.length ?? 0} phiên bản và ${payload.history.length} lượt ôn ra tệp JSON.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xuất dữ liệu.');
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const text = await file.text();
      const payload = JSON.parse(text);
      const res = await importBackupPayload(payload, importMode);
      onArchiveReplaced(res.archive);
      setStatusMsg(
        `Đã nhập ${res.importedCount} mục, ${res.revisionCount} phiên bản và ${res.historyCount} lượt ôn (${importMode === 'merge' ? 'gộp an toàn' : 'thay thế'}).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Tệp sao lưu không hợp lệ.');
    }
    e.target.value = '';
  };

  const handleClearAll = async () => {
    setErrorMsg(null);
    try {
      await clearAllPersonalData();
      onArchiveReplaced([]);
      setConfirmClear(false);
      setStatusMsg('Đã xóa toàn bộ dữ liệu cá nhân trên trình duyệt này.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xóa dữ liệu.');
    }
  };

  const handlePushLocal = async () => {
    setErrorMsg(null);
    try {
      await onPushLocalToCloud();
      setStatusMsg('Đã đồng bộ các mục cục bộ lên tài khoản Google.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể đồng bộ lên đám mây.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#231A15]/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="data-modal-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-6 shadow-[0_18px_48px_-14px_rgba(78,54,41,0.3)] dark:border-[#523E33] dark:bg-[#2E231D]"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="data-modal-title"
              className="text-lg font-extrabold text-[#4E3629] dark:text-[#FDF3E7]"
            >
              Tài khoản, Đồng bộ &amp; Dữ liệu
            </h2>
            <p className="mt-1 text-xs font-medium text-[#735343] dark:text-[#D8BFA9]">
              Hiện có{' '}
              <strong className="font-mono tabular-nums text-[#4E3629] dark:text-[#FDF3E7]">
                {archiveCount}
              </strong>{' '}
              mục lưu trữ trong góc học tập minhann của bạn.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cài đặt dữ liệu"
            className="rounded-full p-1.5 text-[#8C6B59] hover:bg-[#FEE8DD]/70 dark:text-[#D8BFA9] dark:hover:bg-[#3A2C24]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Account & Cross-Device Cloud Sync */}
        <div className="mt-4 rounded-2xl border border-[#EBD8C3] bg-[#FEE8DD]/45 p-4 dark:border-[#523E33] dark:bg-[#3A2C24]">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
            <Cloud className="h-4 w-4 text-[#B84A24] dark:text-[#FFB76D]" />
            Đồng bộ đa thiết bị (Cloud Sync)
          </div>

          {user ? (
            <div className="mt-2.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-bold text-[#4E3629] dark:text-[#FDF3E7]">
                    {user.displayName || 'Tài khoản Google'}
                  </div>
                  <div className="truncate text-[#735343] dark:text-[#D8BFA9]">
                    {user.email}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD8C3] bg-[#FFFDF9] px-3.5 py-1.5 text-xs font-bold text-[#5C412E] hover:bg-[#F9E5CC]/60 dark:border-[#523E33] dark:bg-[#2E231D] dark:text-[#E8D4C2]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Đăng xuất
                </button>
              </div>
              {localUnsyncedCount > 0 && (
                <button
                  type="button"
                  disabled={isSyncing}
                  onClick={handlePushLocal}
                  className="w-full rounded-full bg-[#DD5A28] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#C74B1C] disabled:opacity-60 dark:bg-[#FFB76D] dark:text-[#2E1E14]"
                >
                  {isSyncing
                    ? 'Đang đồng bộ...'
                    : `Đẩy ${localUnsyncedCount} mục trên máy này lên đám mây`}
                </button>
              )}
            </div>
          ) : (
            <div className="mt-2 space-y-2.5 text-xs text-[#6B4F3E] dark:text-[#E8D4C2]">
              <p>
                Bạn đang dùng chế độ lưu cục bộ trên trình duyệt. Đăng nhập Google để tự động sao lưu và đồng bộ Kho lưu trữ, mục tiêu ngày và chuỗi học trên mọi thiết bị.
              </p>
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-2 rounded-full bg-[#DD5A28] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#C74B1C] dark:bg-[#FFB76D] dark:text-[#2E1E14]"
              >
                <LogIn className="h-3.5 w-3.5" />
                Đăng nhập với Google
              </button>
            </div>
          )}
        </div>

        <div className="mt-3 rounded-2xl border border-[#EBD8C3] bg-[#C8E4E8]/35 p-3.5 text-xs leading-relaxed text-[#4E3629] dark:border-[#523E33] dark:bg-[#6C909E]/20 dark:text-[#E8D4C2]">
          <div className="flex items-center gap-1.5 font-extrabold text-[#315462] dark:text-[#C8E4E8]">
            <ShieldCheck className="h-4 w-4" />
            Minh bạch về quyền riêng tư
          </div>
          <p className="mt-1">
            Dữ liệu đám mây chỉ thuộc quyền truy cập riêng của tài khoản bạn. Khi dùng <strong>Phân tích</strong>, <strong>Đọc phát âm AI</strong> hoặc <strong>Giải thích bằng AI</strong>, nội dung gửi đi được xử lý qua Gemini AI.
          </p>
        </div>

        <div className="mt-4 space-y-2.5">
          <button
            type="button"
            onClick={handleExport}
            className="flex w-full items-center justify-between rounded-2xl border border-[#EBD8C3] bg-[#FFFBF5] px-4 py-3 text-left text-sm font-bold text-[#4E3629] transition-colors hover:bg-[#F9E5CC]/55 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#FDF3E7] dark:hover:bg-[#523E33]"
          >
            <span className="inline-flex items-center gap-2.5">
              <Download className="h-4 w-4 text-[#B84A24] dark:text-[#FFB76D]" />
              Xuất dữ liệu sao lưu (.json)
            </span>
            <span className="text-xs font-semibold text-[#8C6B59] dark:text-[#C9B09A]">Sao lưu</span>
          </button>

          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#EBD8C3] bg-[#FFFBF5] px-4 py-2.5 text-xs font-bold text-[#5C412E] dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#E8D4C2]">
            <span>Chế độ khôi phục:</span>
            <label className="inline-flex items-center gap-1">
              <input
                type="radio"
                name="importMode"
                checked={importMode === 'merge'}
                onChange={() => setImportMode('merge')}
                className="accent-[#DD5A28]"
              />
              Gộp an toàn
            </label>
            <label className="inline-flex items-center gap-1">
              <input
                type="radio"
                name="importMode"
                checked={importMode === 'replace'}
                onChange={() => setImportMode('replace')}
                className="accent-[#DD5A28]"
              />
              Thay thế toàn bộ
            </label>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="sr-only"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex w-full items-center justify-between rounded-2xl border border-[#EBD8C3] bg-[#FFFBF5] px-4 py-3 text-left text-sm font-bold text-[#4E3629] transition-colors hover:bg-[#F9E5CC]/55 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#FDF3E7] dark:hover:bg-[#523E33]"
          >
            <span className="inline-flex items-center gap-2.5">
              <Upload className="h-4 w-4 text-[#B84A24] dark:text-[#FFB76D]" />
              Nhập dữ liệu đã sao lưu (.json)
            </span>
            <span className="text-xs font-semibold text-[#8C6B59] dark:text-[#C9B09A]">
              {importMode === 'merge' ? 'Gộp' : 'Thay thế'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleRunAudit}
            className="flex w-full items-center justify-between rounded-2xl border border-[#EBD8C3] bg-[#FFFBF5] px-4 py-3 text-left text-sm font-bold text-[#4E3629] transition-colors hover:bg-[#F9E5CC]/55 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#FDF3E7] dark:hover:bg-[#523E33]"
          >
            <span className="inline-flex items-center gap-2.5">
              <ShieldAlert className="h-4 w-4 text-[#6C909E] dark:text-[#ADCCD1]" />
              Kiểm tra toàn vẹn dữ liệu lưu trữ
            </span>
            <span className="text-xs font-semibold text-[#8C6B59] dark:text-[#C9B09A]">Audit</span>
          </button>

          {auditReport && (
            <div className="rounded-2xl border border-[#EBD8C3] bg-[#FFFBF5] p-3.5 text-xs space-y-1.5 dark:border-[#523E33] dark:bg-[#3A2C24]">
              <div className="font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
                Báo cáo kiểm tra ({auditReport.total} bản ghi cục bộ)
              </div>
              <div className="grid grid-cols-2 gap-1 text-[#6B4F3E] dark:text-[#E8D4C2]">
                <span>wordSnapshot: <strong>{auditReport.withWordSnapshot}</strong></span>
                <span>grammarSnapshot: <strong>{auditReport.withGrammarSnapshot}</strong></span>
                <span>Nhiều snapshot: <strong className={auditReport.incompatibleMultipleSnapshots.length > 0 ? 'text-[#A83B28]' : 'text-[#315236]'}>{auditReport.incompatibleMultipleSnapshots.length}</strong></span>
                <span>Sai category: <strong className={auditReport.categoryMismatch.length > 0 ? 'text-[#A83B28]' : 'text-[#315236]'}>{auditReport.categoryMismatch.length}</strong></span>
                <span>canonicalKey lỗi: <strong className={auditReport.invalidCanonicalKey.length > 0 ? 'text-[#A83B28]' : 'text-[#315236]'}>{auditReport.invalidCanonicalKey.length}</strong></span>
                <span>Trùng lặp: <strong className={auditReport.duplicates.length > 0 ? 'text-[#A83B28]' : 'text-[#315236]'}>{auditReport.duplicates.length}</strong></span>
                <span className="col-span-2">Thiếu snapshot chính: <strong>{auditReport.missingSnapshot.length}</strong></span>
              </div>
              {[
                ...auditReport.incompatibleMultipleSnapshots,
                ...auditReport.categoryMismatch,
                ...auditReport.invalidCanonicalKey,
              ]
                .slice(0, 5)
                .map((a, idx) => (
                  <div key={`${a.itemId}-${idx}`} className="rounded-xl bg-[#FFCCCC]/45 px-2.5 py-1.5 text-[11px] text-[#832C22] dark:bg-[#E8755B]/20 dark:text-[#FFD2CC]">
                    <span className="font-korean font-bold">{a.korean}</span>: {a.issue}
                  </div>
                ))}
            </div>
          )}

          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="flex w-full items-center justify-between rounded-2xl border border-[#E8755B]/40 bg-[#FFCCCC]/25 px-4 py-3 text-left text-sm font-bold text-[#A83B28] transition-colors hover:bg-[#FFCCCC]/55 dark:border-[#E8755B]/45 dark:bg-[#E8755B]/15 dark:text-[#FFD2CC]"
            >
              <span className="inline-flex items-center gap-2.5">
                <Trash2 className="h-4 w-4" />
                Xóa toàn bộ dữ liệu cá nhân
              </span>
              <span className="text-xs font-semibold">Không thể hoàn tác</span>
            </button>
          ) : (
            <div className="rounded-2xl border border-[#E8755B]/50 bg-[#FFCCCC]/45 p-3.5 text-xs dark:bg-[#E8755B]/20">
              <p className="font-extrabold text-[#832C22] dark:text-[#FFD2CC]">
                Xác nhận xóa vĩnh viễn toàn bộ {archiveCount} mục và lịch sử ôn tập?
              </p>
              <div className="mt-2.5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="rounded-full border border-[#EBD8C3] bg-[#FFFFFF] px-3.5 py-1.5 font-bold text-[#5C412E] dark:border-[#523E33] dark:bg-[#2E231D] dark:text-[#E8D4C2]"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="rounded-full bg-[#C94A38] px-3.5 py-1.5 font-bold text-white hover:bg-[#A83B28]"
                >
                  Xóa tất cả
                </button>
              </div>
            </div>
          )}
        </div>

        {statusMsg && (
          <p className="mt-4 text-xs font-bold text-[#315236] dark:text-[#D4E69E]">{statusMsg}</p>
        )}
        {errorMsg && (
          <p className="mt-4 text-xs font-bold text-[#A83B28] dark:text-[#FFD2CC]">{errorMsg}</p>
        )}
      </div>
    </div>
  );
}
