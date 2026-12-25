import { BadgeCheck, BookmarkCheck } from 'lucide-react';
import { KnowledgeStatus } from '../types/hangul';

interface KnowledgeStatusBadgeProps {
  status: KnowledgeStatus;
  compact?: boolean;
  iconOnly?: boolean;
  className?: string;
}

export function KnowledgeStatusBadge({
  status,
  compact = false,
  iconOnly = false,
  className = '',
}: KnowledgeStatusBadgeProps) {
  if (status === 'saved_deep') {
    if (iconOnly) {
      return (
        <span
          className={`inline-flex shrink-0 items-center justify-center rounded-full bg-[#B2D0B5]/55 p-0.5 text-[#315236] ring-1 ring-[#9FAF64]/45 dark:bg-[#9FAF64]/28 dark:text-[#D4E69E] dark:ring-[#B2D0B5]/35 ${className}`}
          title="Đã phân tích sâu & cập nhật"
          aria-label="Đã phân tích sâu & cập nhật"
        >
          <BadgeCheck className="h-3.5 w-3.5" />
        </span>
      );
    }

    return (
      <span
        className={`inline-flex shrink-0 items-center gap-1 rounded-full bg-[#B2D0B5]/55 px-2 py-0.5 text-[10px] font-extrabold text-[#315236] ring-1 ring-[#9FAF64]/45 whitespace-nowrap dark:bg-[#9FAF64]/28 dark:text-[#D4E69E] dark:ring-[#B2D0B5]/35 ${className}`}
        title="Kiến thức đã được phân tích sâu và cập nhật"
      >
        <BadgeCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>{compact ? 'Phân tích sâu' : 'Đã phân tích sâu'}</span>
      </span>
    );
  }

  if (status === 'saved_basic') {
    if (iconOnly) {
      return (
        <span
          className={`inline-flex shrink-0 items-center justify-center rounded-full bg-[#FFDB7B]/55 p-0.5 text-[#734A08] dark:bg-[#EAAF3E]/25 dark:text-[#FFE099] ${className}`}
          title="Đã lưu bản cơ bản"
          aria-label="Đã lưu bản cơ bản"
        >
          <BookmarkCheck className="h-3.5 w-3.5" />
        </span>
      );
    }

    return (
      <span
        className={`inline-flex shrink-0 items-center gap-1 rounded-full bg-[#FFDB7B]/55 px-2 py-0.5 text-[10px] font-extrabold text-[#734A08] whitespace-nowrap dark:bg-[#EAAF3E]/25 dark:text-[#FFE099] ${className}`}
        title="Đã lưu thông tin cơ bản — có thể phân tích sâu và cập nhật"
      >
        <BookmarkCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>{compact ? 'Cơ bản' : 'Đã lưu (Cơ bản)'}</span>
      </span>
    );
  }

  if (iconOnly || compact) return null;

  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full bg-[#C8E4E8]/55 px-2 py-0.5 text-[10px] font-extrabold text-[#2D4F5C] whitespace-nowrap dark:bg-[#6C909E]/25 dark:text-[#C8E4E8] ${className}`}
    >
      Mới
    </span>
  );
}
