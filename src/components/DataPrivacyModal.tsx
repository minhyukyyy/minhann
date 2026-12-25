import React, { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Cloud,
  Download,
  LogIn,
  LogOut,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ArchiveAuditReport, ArchiveItem, BackupPayload } from '../types/hangul';
import { auditArchiveIntegrity } from '../utils/archiveMatch';
import {
  clearAllPersonalData,
  exportBackupPayload,
  getPreReplaceBackupSummary,
  importBackupPayload,
  restorePreReplaceBackup,
  validateBackupPayload,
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
  const [pendingReplace, setPendingReplace] = useState<{
    payload: BackupPayload;
    validArchiveCount: number;
    validHistoryCount: number;
    skippedInvalidItems: number;
    fileName: string;
  } | null>(null);
  const [preReplaceBackup, setPreReplaceBackup] = useState<{
    createdAt: number;
    archiveCount: number;
    historyCount: number;
  } | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const refreshSafetyBackup = () => {
    void getPreReplaceBackupSummary().then(setPreReplaceBackup);
  };

  useEffect(() => {
    refreshSafetyBackup();
  }, []);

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
      a.download = `minhann-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setStatusMsg(
        `Đã xuất ${payload.archive.length} mục và ${payload.history.length} lượt ôn ra tệp JSON.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xuất dữ liệu.');
    }
  };

  const applyImport = async (payload: BackupPayload, mode: 'merge' | 'replace') => {
    setIsBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await importBackupPayload(payload, mode);
      onArchiveReplaced(res.archive);
      setPendingReplace(null);
      if (res.createdSafetyBackup) {
        refreshSafetyBackup();
      }
      if (mode === 'merge') {
        setStatusMsg(
          `Đã gộp an toàn: +${res.importedCount} mới, ${res.updatedCount} cập nhật, ${res.skippedCount} bỏ qua, +${res.historyCount} lượt ôn.`
        );
      } else {
        setStatusMsg(
          `Đã thay thế Kho bằng ${res.importedCount} mục (+${res.historyCount} lượt ôn mới, giữ nguyên lịch sử ôn). Đã tự động lưu bản dự phòng an toàn.`
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể nhập tệp sao lưu.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setPendingReplace(null);
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      const checked = validateBackupPayload(parsed);
      if (!checked.valid || !checked.payload) {
        setErrorMsg(checked.error || 'Tệp sao lưu không hợp lệ.');
      } else if (importMode === 'replace') {
        setPendingReplace({
          payload: checked.payload,
          validArchiveCount: checked.validArchiveCount,
          validHistoryCount: checked.validHistoryCount,
          skippedInvalidItems: checked.skippedInvalidItems,
          fileName: file.name,
        });
      } else {
        await applyImport(checked.payload, 'merge');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Tệp sao lưu không phải JSON hợp lệ.');
    }
    e.target.value = '';
  };

  const handleRestoreSafetyBackup = async () => {
    setIsBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const restored = await restorePreReplaceBackup();
      onArchiveReplaced(restored);
      setStatusMsg(
        `Đã khôi phục bản dự phòng trước khi thay thế (${restored.length} mục).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể khôi phục bản dự phòng.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleClearAll = async () => {
    setErrorMsg(null);
    try {
      await clearAllPersonalData();
      onArchiveReplaced([]);
      setPreReplaceBackup(null);
      setPendingReplace(null);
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
                onChange={() => {
                  setImportMode('merge');
                  setPendingReplace(null);
                }}
                className="accent-[#DD5A28]"
              />
              Gộp an toàn
            </label>
            <label className="inline-flex items-center gap-1">
              <input
                type="radio"
                name="importMode"
                checked={importMode === 'replace'}
                onChange={() => {
                  setImportMode('replace');
                  setPendingReplace(null);
                }}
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
            disabled={isBusy}
            onClick={() => fileRef.current?.click()}
            className="flex w-full items-center justify-between rounded-2xl border border-[#EBD8C3] bg-[#FFFBF5] px-4 py-3 text-left text-sm font-bold text-[#4E3629] transition-colors hover:bg-[#F9E5CC]/55 disabled:opacity-60 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#FDF3E7] dark:hover:bg-[#523E33]"
          >
            <span className="inline-flex items-center gap-2.5">
              <Upload className="h-4 w-4 text-[#B84A24] dark:text-[#FFB76D]" />
              Nhập dữ liệu đã sao lưu (.json)
            </span>
            <span className="text-xs font-semibold text-[#8C6B59] dark:text-[#C9B09A]">
              {importMode === 'merge' ? 'Gộp' : 'Thay thế'}
            </span>
          </button>

          {pendingReplace && (
            <div className="rounded-2xl border border-[#EAAF3E]/70 bg-[#FFDB7B]/30 p-3.5 text-xs space-y-2 dark:border-[#FFDB7B]/45 dark:bg-[#EAAF3E]/15">
              <div className="flex items-start gap-2 font-extrabold text-[#5C3A06] dark:text-[#FFE099]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Cảnh báo: Bạn sắp thay thế {archiveCount} mục hiện có bằng{' '}
                  {pendingReplace.validArchiveCount} mục từ “{pendingReplace.fileName}”.
                </span>
              </div>
              <p className="text-[11px] leading-relaxed text-[#6B4F3E] dark:text-[#E8D4C2]">
                Hệ thống sẽ <strong>tự động tạo bản dự phòng an toàn</strong> trước khi thay thế và luôn giữ nguyên lịch sử ôn tập
                {pendingReplace.validHistoryCount > 0
                  ? ` (kèm gộp thêm ${pendingReplace.validHistoryCount} lượt ôn từ tệp)`
                  : ''}
                {pendingReplace.skippedInvalidItems > 0
                  ? `. Đã bỏ qua ${pendingReplace.skippedInvalidItems} mục không hợp lệ.`
                  : '.'}
              </p>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setPendingReplace(null)}
                  className="rounded-full border border-[#EBD8C3] bg-[#FFFDF9] px-3.5 py-1.5 font-bold text-[#5C412E] hover:bg-[#F9E5CC]/60 dark:border-[#523E33] dark:bg-[#2E231D] dark:text-[#E8D4C2]"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void applyImport(pendingReplace.payload, 'replace')}
                  className="rounded-full bg-[#B84A24] px-3.5 py-1.5 font-extrabold text-white hover:bg-[#993B1B] disabled:opacity-60 dark:bg-[#FFB76D] dark:text-[#2E1E14]"
                >
                  {isBusy ? 'Đang thay thế...' : 'Xác nhận thay thế'}
                </button>
              </div>
            </div>
          )}

          {preReplaceBackup && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleRestoreSafetyBackup()}
              className="flex w-full items-center justify-between rounded-2xl border border-[#9FAF64]/55 bg-[#B2D0B5]/25 px-4 py-3 text-left text-xs font-bold text-[#315236] transition-colors hover:bg-[#B2D0B5]/45 disabled:opacity-60 dark:border-[#B2D0B5]/40 dark:bg-[#9FAF64]/15 dark:text-[#D4E69E]"
            >
              <span className="inline-flex items-center gap-2">
                <RotateCcw className="h-4 w-4 shrink-0" />
                <span>
                  Khôi phục bản dự phòng trước khi thay thế ({preReplaceBackup.archiveCount} mục)
                </span>
              </span>
              <span className="shrink-0 text-[11px] font-semibold opacity-80">
                {new Date(preReplaceBackup.createdAt).toLocaleDateString('vi-VN')}
              </span>
            </button>
          )}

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
