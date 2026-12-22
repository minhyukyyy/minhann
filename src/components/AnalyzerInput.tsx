import React, { useRef, useState } from 'react';
import { ClipboardPaste, Eraser, ImageUp, Loader2, Search } from 'lucide-react';
import { SAMPLE_PROMPTS } from '../utils/seedData';

interface AnalyzerInputProps {
  value: string;
  onChange: (val: string) => void;
  onAnalyze: (textOverride?: string) => void;
  onLoadSample: (text: string) => void;
  isLoading: boolean;
  isOcrLoading: boolean;
  onOcrFile: (file: File) => void;
  errorMessage?: string | null;
  hasResult: boolean;
}

export function AnalyzerInput({
  value,
  onChange,
  onAnalyze,
  onLoadSample,
  isLoading,
  isOcrLoading,
  onOcrFile,
  errorMessage,
  hasResult,
}: AnalyzerInputProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [pasteFeedback, setPasteFeedback] = useState<string | null>(null);

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        onChange(text);
        setPasteFeedback(null);
      } else {
        setPasteFeedback('Clipboard hiện đang trống.');
      }
    } catch {
      setPasteFeedback('Trình duyệt không cho phép đọc clipboard tự động. Hãy dùng Ctrl/Cmd + V.');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onOcrFile(file);
    }
    e.target.value = '';
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      if (value.trim() && !isLoading) {
        onAnalyze();
      }
    }
  };

  return (
    <section
      aria-label="Khu vực nhập nội dung phân tích"
      className={hasResult ? 'mb-6' : 'mx-auto max-w-3xl pt-8 pb-6 sm:pt-14'}
    >
      {!hasResult && (
        <div className="mb-8 text-center">
          <h1 className="text-balance text-3xl font-bold tracking-tight text-[#111827] sm:text-4xl dark:text-[#F3F4F6]">
            Phân tích tiếng Hàn chuyên sâu
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-[#525B6B] sm:text-base dark:text-[#94A3B8]">
            Nhập bất kỳ câu, từ vựng, ngữ pháp, thành ngữ hoặc đoạn hội thoại nào. Hệ thống tự nhận diện loại nội dung, bóc tách hình thái và dựng cây cấu trúc cú pháp.
          </p>
        </div>
      )}

      <div className="rounded-xl border border-[#E2E6EC] bg-[#FFFFFF] p-4 shadow-sm transition-colors focus-within:border-[#1E3A8A]/60 sm:p-5 dark:border-[#243044] dark:bg-[#131A26] dark:focus-within:border-[#60A5FA]/60">
        <label htmlFor="hangul-input" className="sr-only">
          Nội dung tiếng Hàn cần phân tích
        </label>
        <textarea
          id="hangul-input"
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            if (pasteFeedback) setPasteFeedback(null);
          }}
          onKeyDown={handleKeyDown}
          rows={hasResult ? 2 : 4}
          placeholder="Nhập câu tiếng Hàn, từ vựng, ngữ pháp hoặc nội dung bất kỳ bạn muốn tìm hiểu..."
          className="font-korean w-full resize-none bg-transparent text-lg leading-relaxed text-[#111827] placeholder:font-sans placeholder:text-base placeholder:text-[#7E8796] focus:outline-none sm:text-xl dark:text-[#F3F4F6] dark:placeholder:text-[#64748B]"
        />

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E6EC] pt-3 dark:border-[#243044]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePaste}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E6EC] px-3 py-2 text-xs font-medium text-[#374151] transition-colors hover:bg-[#F3F4F6] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] dark:border-[#243044] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B]"
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
              Dán văn bản
            </button>

            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={handleFileChange}
              className="sr-only"
              aria-label="Chọn hình ảnh để trích xuất tiếng Hàn bằng OCR"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={isOcrLoading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E6EC] px-3 py-2 text-xs font-medium text-[#374151] transition-colors hover:bg-[#F3F4F6] disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] dark:border-[#243044] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B]"
            >
              {isOcrLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ImageUp className="h-3.5 w-3.5" />
              )}
              {isOcrLoading ? 'Đang quét OCR...' : 'Ảnh / OCR'}
            </button>

            {value && (
              <button
                type="button"
                onClick={() => onChange('')}
                aria-label="Xóa nội dung"
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium text-[#525B6B] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] dark:text-[#94A3B8] dark:hover:bg-[#1E293B] dark:hover:text-[#F3F4F6]"
              >
                <Eraser className="h-3.5 w-3.5" />
                Xóa nội dung
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => onAnalyze()}
            disabled={!value.trim() || isLoading}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1E3A8A] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] focus-visible:ring-offset-2 dark:bg-[#2563EB] dark:hover:bg-[#3B82F6] dark:focus-visible:ring-offset-[#0B0F17]"
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Search className="h-4 w-4" />
            )}
            {isLoading ? 'Đang phân tích...' : 'Phân tích'}
          </button>
        </div>

        {(pasteFeedback || errorMessage) && (
          <div
            role="alert"
            className="mt-3 rounded-lg border border-[#DC2626]/25 bg-[#DC2626]/5 px-3 py-2 text-xs text-[#B91C1C] dark:border-[#F87171]/30 dark:bg-[#DC2626]/15 dark:text-[#FCA5A5]"
          >
            {errorMessage || pasteFeedback}
          </div>
        )}
      </div>

      {/* Quick sample prompts */}
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-[#525B6B] dark:text-[#94A3B8]">
        <span className="font-medium">Thử nhanh:</span>
        {SAMPLE_PROMPTS.map((sample) => (
          <button
            key={sample.text}
            type="button"
            disabled={isLoading}
            onClick={() => onLoadSample(sample.text)}
            className="font-korean underline decoration-[#CBD5E1] underline-offset-4 transition-colors hover:text-[#1E3A8A] hover:decoration-[#1E3A8A] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] dark:decoration-[#334155] dark:hover:text-[#60A5FA] dark:hover:decoration-[#60A5FA]"
          >
            {sample.label}
          </button>
        ))}
      </div>

      {!hasResult && (
        <p className="mt-6 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
          Dữ liệu lưu trữ cá nhân nằm trên trình duyệt (IndexedDB). Khi nhấn Phân tích hoặc OCR, nội dung sẽ được gửi tới dịch vụ Gemini AI phía máy chủ để xử lý.
        </p>
      )}
    </section>
  );
}
