import { useState } from 'react';
import { ChevronDown, ChevronUp, Palette } from 'lucide-react';
import { POS_LEGEND_LIST, SYNTAX_LEGEND_LIST } from '../utils/colorSystem';

interface ColorLegendProps {
  defaultOpen?: boolean;
  mode?: 'both' | 'pos' | 'syntax';
}

export function ColorLegend({ defaultOpen = false, mode = 'both' }: ColorLegendProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="rounded-lg border border-[#E2E6EC] bg-[#FFFFFF] dark:border-[#243044] dark:bg-[#131A26]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-medium text-[#374151] transition-colors hover:bg-[#F8F9FB] dark:text-[#CBD5E1] dark:hover:bg-[#1C2536]"
      >
        <span className="inline-flex items-center gap-2">
          <Palette className="h-3.5 w-3.5 text-[#525B6B] dark:text-[#94A3B8]" />
          Bảng chú giải hai hệ thống màu (Từ loại / Hình thái &amp; Cấu trúc cú pháp)
        </span>
        {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
      </button>

      {open && (
        <div className="grid gap-5 border-t border-[#E2E6EC] p-4 md:grid-cols-2 dark:border-[#243044]">
          {(mode === 'both' || mode === 'pos') && (
            <div>
              <h4 className="mb-2.5 text-xs font-semibold text-[#111827] dark:text-[#F3F4F6]">
                A. Mã màu Từ loại &amp; Hình thái (POS &amp; Morphemes)
              </h4>
              <div className="grid grid-cols-1 gap-x-4 gap-y-1.5 sm:grid-cols-2">
                {POS_LEGEND_LIST.map((item) => (
                  <div key={item.key} className="flex items-center gap-2 text-xs">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-sm"
                      style={{ backgroundColor: item.hex }}
                      aria-hidden="true"
                    />
                    <span className="font-mono text-[11px] font-medium text-[#525B6B] dark:text-[#94A3B8]">
                      {item.shortCode}
                    </span>
                    <span className="truncate text-[#374151] dark:text-[#CBD5E1]">{item.labelVi}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(mode === 'both' || mode === 'syntax') && (
            <div>
              <h4 className="mb-2.5 text-xs font-semibold text-[#111827] dark:text-[#F3F4F6]">
                B. Mã màu Cây cấu trúc cú pháp (Syntax Tree Roles)
              </h4>
              <div className="grid grid-cols-1 gap-x-4 gap-y-1.5 sm:grid-cols-2">
                {SYNTAX_LEGEND_LIST.map((item) => (
                  <div key={item.key} className="flex items-center gap-2 text-xs">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-sm"
                      style={{ backgroundColor: item.hex }}
                      aria-hidden="true"
                    />
                    <span className="font-mono text-[11px] font-medium text-[#525B6B] dark:text-[#94A3B8]">
                      {item.shortCode}
                    </span>
                    <span className="truncate text-[#374151] dark:text-[#CBD5E1]">{item.labelVi}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
