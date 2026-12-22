import React, { useRef, useState } from 'react';
import { ClipboardPaste, Eraser, ImageUp, Loader2, Search } from 'lucide-react';
import { SAMPLE_PROMPTS } from '../utils/seedData';
import { DoodleCloudRain, DoodleSparkle, DoodleWavyDivider } from './DoodleIcons';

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
      {!hasResult ? (
        <div className="relative mb-8 text-center">
          <div className="mb-3 flex items-center justify-center gap-2">
            <DoodleSparkle className="h-5 w-5" color="#ADCCD1" />
            <DoodleCloudRain className="h-16 w-20" />
            <DoodleSparkle className="h-4 w-4" color="#FFB76D" />
          </div>
          <h1 className="text-balance text-3xl font-extrabold tracking-tight text-[#4E3629] sm:text-4xl dark:text-[#FDF3E7]">
            Học tiếng Hàn thật nhẹ nhàng cùng minhann
          </h1>
          <DoodleWavyDivider className="mx-auto mt-3 h-3 w-44 text-[#EABD86]" />
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-[#735343] sm:text-base dark:text-[#D8BFA9]">
            Nhập bất kỳ câu, từ vựng, ngữ pháp, thành ngữ hoặc đoạn hội thoại nào. Mình sẽ bóc tách từng hình vị và vẽ cây cú pháp xinh xắn cho bạn.
          </p>
        </div>
      ) : null}

      <div className="rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-4 shadow-[0_8px_28px_-12px_rgba(170,105,91,0.16)] transition-all focus-within:border-[#F97940]/70 focus-within:shadow-[0_10px_32px_-12px_rgba(249,121,64,0.2)] sm:p-5 dark:border-[#523E33] dark:bg-[#2E231D] dark:focus-within:border-[#FFB76D]/70">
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
          className="font-korean w-full resize-none bg-transparent text-lg font-medium leading-relaxed text-[#4E3629] placeholder:font-sans placeholder:text-base placeholder:font-normal placeholder:text-[#9A7A68] focus:outline-none sm:text-xl dark:text-[#FDF3E7] dark:placeholder:text-[#A98D77]"
        />

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-[#EBD8C3] pt-3.5 dark:border-[#523E33]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePaste}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD8C3] bg-[#F9E5CC]/45 px-3.5 py-2 text-xs font-bold text-[#5C412E] transition-colors hover:bg-[#F9E5CC]/85 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97940] dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#E8D4C2] dark:hover:bg-[#523E33]"
            >
              <ClipboardPaste className="h-3.5 w-3.5 text-[#AA695B] dark:text-[#FFB76D]" />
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
              className="inline-flex items-center gap-1.5 rounded-full border border-[#ADCCD1]/65 bg-[#C8E4E8]/45 px-3.5 py-2 text-xs font-bold text-[#315462] transition-colors hover:bg-[#C8E4E8]/80 disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97940] dark:border-[#6C909E]/60 dark:bg-[#6C909E]/25 dark:text-[#C8E4E8] dark:hover:bg-[#6C909E]/40"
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
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold text-[#8C6B59] transition-colors hover:bg-[#FEE8DD]/70 hover:text-[#4E3629] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97940] dark:text-[#C9B09A] dark:hover:bg-[#3A2C24] dark:hover:text-[#FDF3E7]"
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
            className="inline-flex items-center gap-2 rounded-full bg-[#DD5A28] px-6 py-2.5 text-sm font-extrabold text-white shadow-[0_6px_18px_-6px_rgba(221,90,40,0.5)] transition-all hover:bg-[#C74B1C] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97940] focus-visible:ring-offset-2 dark:bg-[#FFB76D] dark:text-[#2E1E14] dark:shadow-[0_6px_18px_-6px_rgba(255,183,109,0.4)] dark:hover:bg-[#FFC785] dark:focus-visible:ring-offset-[#231A15]"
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
            className="mt-3 rounded-2xl border border-[#E8755B]/35 bg-[#FFCCCC]/45 px-4 py-2.5 text-xs font-semibold text-[#832C22] dark:border-[#E8755B]/45 dark:bg-[#E8755B]/20 dark:text-[#FFD2CC]"
          >
            {errorMessage || pasteFeedback}
          </div>
        )}
      </div>

      {/* Playful pill quick-sample chips */}
      <div className="mt-3.5 flex flex-wrap items-center gap-2 text-xs text-[#735343] dark:text-[#D8BFA9]">
        <span className="font-extrabold text-[#AA695B] dark:text-[#EABD86]">Thử nhanh:</span>
        {SAMPLE_PROMPTS.map((sample) => (
          <button
            key={sample.text}
            type="button"
            disabled={isLoading}
            onClick={() => onLoadSample(sample.text)}
            className="font-korean rounded-full border border-[#EBD8C3] bg-[#FFFDF9] px-3 py-1 font-semibold text-[#5C412E] transition-colors hover:border-[#F97940]/60 hover:bg-[#FEE8DD]/70 hover:text-[#B84A24] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97940] dark:border-[#523E33] dark:bg-[#2E231D] dark:text-[#E8D4C2] dark:hover:border-[#FFB76D]/60 dark:hover:bg-[#3A2C24] dark:hover:text-[#FFB76D]"
          >
            {sample.label}
          </button>
        ))}
      </div>

      {!hasResult && (
        <p className="mt-6 text-center text-xs font-medium text-[#8C6B59] dark:text-[#B89A82]">
          Dữ liệu lưu trữ cá nhân nằm an toàn trên trình duyệt (IndexedDB) và đồng bộ khi bạn đăng nhập Google. Khi nhấn Phân tích hoặc OCR, nội dung sẽ được xử lý qua Gemini AI.
        </p>
      )}
    </section>
  );
}
