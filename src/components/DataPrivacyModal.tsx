import React, { useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { Cloud, Download, LogIn, LogOut, ShieldCheck, Trash2, Upload, X } from 'lucide-react';
import { ArchiveItem } from '../types/hangul';
import {
  clearAllPersonalData,
  exportBackupPayload,
  importBackupPayload,
} from '../utils/archiveDb';

interface DataPrivacyModalProps {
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

  const handleExport = async () => {
    setErrorMsg(null);
    try {
      const payload = await exportBackupPayload();
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `hangul-ai-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setStatusMsg(`Đã xuất ${payload.archive.length} mục lưu trữ ra tệp JSON.`);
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
      const res = await importBackupPayload(payload, 'merge');
      onArchiveReplaced(res.archive);
      setStatusMsg(`Đã nhập thành công ${res.importedCount} mục vào kho lưu trữ.`);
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0F17]/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="data-modal-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-[#E2E6EC] bg-[#FFFFFF] p-6 shadow-2xl dark:border-[#243044] dark:bg-[#131A26]"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="data-modal-title"
              className="text-lg font-bold text-[#111827] dark:text-[#F3F4F6]"
            >
              Tài khoản, Đồng bộ &amp; Dữ liệu
            </h2>
            <p className="mt-1 text-xs text-[#525B6B] dark:text-[#94A3B8]">
              Hiện có{' '}
              <strong className="font-mono tabular-nums text-[#111827] dark:text-[#F3F4F6]">
                {archiveCount}
              </strong>{' '}
              mục lưu trữ trong kho học tập của bạn.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cài đặt dữ liệu"
            className="rounded-lg p-1 text-[#525B6B] hover:bg-[#F3F4F6] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Account & Cross-Device Cloud Sync */}
        <div className="mt-4 rounded-lg border border-[#E2E6EC] bg-[#F8F9FB] p-4 dark:border-[#243044] dark:bg-[#0B0F17]">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#111827] dark:text-[#F3F4F6]">
            <Cloud className="h-4 w-4 text-[#1E3A8A] dark:text-[#60A5FA]" />
            Đồng bộ đa thiết bị (Cloud Sync)
          </div>

          {user ? (
            <div className="mt-2.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-[#111827] dark:text-[#F3F4F6]">
                    {user.displayName || 'Tài khoản Google'}
                  </div>
                  <div className="truncate text-[#525B6B] dark:text-[#94A3B8]">
                    {user.email}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E6EC] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#F3F4F6] dark:border-[#243044] dark:bg-[#131A26] dark:text-[#CBD5E1]"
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
                  className="w-full rounded-lg bg-[#1E3A8A] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1D4ED8] disabled:opacity-60"
                >
                  {isSyncing
                    ? 'Đang đồng bộ...'
                    : `Đẩy ${localUnsyncedCount} mục trên máy này lên đám mây`}
                </button>
              )}
            </div>
          ) : (
            <div className="mt-2 space-y-2.5 text-xs text-[#525B6B] dark:text-[#94A3B8]">
              <p>
                Bạn đang dùng chế độ lưu cục bộ trên trình duyệt. Đăng nhập Google để tự động sao lưu và đồng bộ Kho lưu trữ, mục tiêu ngày và chuỗi học trên mọi thiết bị.
              </p>
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2 text-xs font-medium text-white hover:bg-[#1D4ED8] dark:bg-[#2563EB]"
              >
                <LogIn className="h-3.5 w-3.5" />
                Đăng nhập với Google
              </button>
            </div>
          )}
        </div>

        <div className="mt-3 rounded-lg border border-[#E2E6EC] bg-[#F8F9FB] p-3.5 text-xs leading-relaxed text-[#374151] dark:border-[#243044] dark:bg-[#0B0F17] dark:text-[#CBD5E1]">
          <div className="flex items-center gap-1.5 font-semibold text-[#111827] dark:text-[#F3F4F6]">
            <ShieldCheck className="h-4 w-4 text-[#1E3A8A] dark:text-[#60A5FA]" />
            Minh bạch về quyền riêng tư
          </div>
          <p className="mt-1">
            Dữ liệu đám mây chỉ thuộc quyền truy cập riêng của tài khoản bạn. Khi dùng <strong>Phân tích</strong>, <strong>OCR ảnh</strong> hoặc <strong>Giải thích bằng AI</strong>, nội dung gửi đi được xử lý qua Gemini AI.
          </p>
        </div>

        <div className="mt-4 space-y-2.5">
          <button
            type="button"
            onClick={handleExport}
            className="flex w-full items-center justify-between rounded-lg border border-[#E2E6EC] px-4 py-3 text-left text-sm font-medium text-[#111827] transition-colors hover:bg-[#F8F9FB] dark:border-[#243044] dark:text-[#F3F4F6] dark:hover:bg-[#1C2536]"
          >
            <span className="inline-flex items-center gap-2.5">
              <Download className="h-4 w-4 text-[#1E3A8A] dark:text-[#60A5FA]" />
              Xuất dữ liệu sao lưu (.json)
            </span>
            <span className="text-xs text-[#525B6B] dark:text-[#94A3B8]">Sao lưu</span>
          </button>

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
            className="flex w-full items-center justify-between rounded-lg border border-[#E2E6EC] px-4 py-3 text-left text-sm font-medium text-[#111827] transition-colors hover:bg-[#F8F9FB] dark:border-[#243044] dark:text-[#F3F4F6] dark:hover:bg-[#1C2536]"
          >
            <span className="inline-flex items-center gap-2.5">
              <Upload className="h-4 w-4 text-[#1E3A8A] dark:text-[#60A5FA]" />
              Nhập dữ liệu đã sao lưu (.json)
            </span>
            <span className="text-xs text-[#525B6B] dark:text-[#94A3B8]">Khôi phục</span>
          </button>

          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="flex w-full items-center justify-between rounded-lg border border-[#DC2626]/25 px-4 py-3 text-left text-sm font-medium text-[#B91C1C] transition-colors hover:bg-[#DC2626]/5 dark:border-[#F87171]/30 dark:text-[#FCA5A5] dark:hover:bg-[#DC2626]/10"
            >
              <span className="inline-flex items-center gap-2.5">
                <Trash2 className="h-4 w-4" />
                Xóa toàn bộ dữ liệu cá nhân
              </span>
              <span className="text-xs">Không thể hoàn tác</span>
            </button>
          ) : (
            <div className="rounded-lg border border-[#DC2626]/40 bg-[#DC2626]/10 p-3.5 text-xs">
              <p className="font-semibold text-[#B91C1C] dark:text-[#FCA5A5]">
                Xác nhận xóa vĩnh viễn toàn bộ {archiveCount} mục và lịch sử ôn tập?
              </p>
              <div className="mt-2.5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="rounded-md border border-[#E2E6EC] bg-[#FFFFFF] px-3 py-1.5 font-medium text-[#374151] dark:border-[#243044] dark:bg-[#0B0F17] dark:text-[#CBD5E1]"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="rounded-md bg-[#DC2626] px-3 py-1.5 font-medium text-white hover:bg-[#B91C1C]"
                >
                  Xóa tất cả
                </button>
              </div>
            </div>
          )}
        </div>

        {statusMsg && (
          <p className="mt-4 text-xs font-medium text-[#15803D] dark:text-[#86EFAC]">{statusMsg}</p>
        )}
        {errorMsg && (
          <p className="mt-4 text-xs font-medium text-[#B91C1C] dark:text-[#FCA5A5]">{errorMsg}</p>
        )}
      </div>
    </div>
  );
}
