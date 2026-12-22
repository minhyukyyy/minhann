import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  GitBranch,
  RotateCcw,
  Table as TableIcon,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { SyntaxNode } from '../types/hangul';
import { getColorClasses, getSyntaxSpec } from '../utils/colorSystem';

interface ParseTreeViewerProps {
  root: SyntaxNode;
  selectedNodeId: string | null;
  selectedMorphemeId: string | null;
  onSelectNode: (node: SyntaxNode) => void;
}

interface FlatRow {
  node: SyntaxNode;
  depth: number;
}

function flattenTree(node: SyntaxNode, depth = 0): FlatRow[] {
  const rows: FlatRow[] = [{ node, depth }];
  if (node.children) {
    for (const child of node.children) {
      rows.push(...flattenTree(child, depth + 1));
    }
  }
  return rows;
}

export function ParseTreeViewer({
  root,
  selectedNodeId,
  selectedMorphemeId,
  onSelectNode,
}: ParseTreeViewerProps) {
  const [viewMode, setViewMode] = useState<'tree' | 'table'>('tree');
  const isWideTree = (root.children?.length ?? 0) >= 5;
  const [zoom, setZoom] = useState<number>(isWideTree ? 0.78 : 1);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());

  const flatRows = useMemo(() => flattenTree(root), [root]);

  const toggleCollapse = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const isNodeHighlighted = (node: SyntaxNode): boolean => {
    if (selectedNodeId && selectedNodeId === node.id) return true;
    if (selectedMorphemeId && node.morphemeIds.includes(selectedMorphemeId)) return true;
    return false;
  };

  const renderTreeNode = (node: SyntaxNode, isRoot = false) => {
    const spec = getSyntaxSpec(node.role);
    const colorCls = getColorClasses(spec);
    const highlighted = isNodeHighlighted(node);
    const hasChildren = Boolean(node.children && node.children.length > 0);
    const isCollapsed = collapsedIds.has(node.id);

    return (
      <div key={node.id} className="flex flex-col items-center">
        <div className="relative">
          <button
            type="button"
            onClick={() => onSelectNode(node)}
            className={`group flex flex-col items-center rounded-lg border px-2 py-1.5 text-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] ${colorCls} ${
              isRoot
                ? 'min-w-[240px] max-w-[460px] px-4 py-2'
                : 'min-w-[72px] max-w-[144px]'
            } ${
              highlighted
                ? 'ring-2 ring-[#1E3A8A] shadow-md dark:ring-[#60A5FA]'
                : 'hover:shadow-sm'
            }`}
          >
            <div className="flex w-full items-center justify-center gap-1 text-[10px] font-medium leading-tight opacity-90 whitespace-nowrap">
              <span className="font-mono font-semibold">{spec.shortCode}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{node.labelVi}</span>
            </div>
            <div
              className={`font-korean mt-0.5 font-semibold leading-snug text-[#111827] dark:text-[#F8FAFC] ${
                isRoot ? 'text-sm sm:text-base' : 'text-xs sm:text-[13px]'
              }`}
            >
              {node.koreanText}
            </div>
            <div className="mt-0.5 line-clamp-1 text-[10px] text-[#475569] dark:text-[#CBD5E1]">
              {node.meaningVi}
            </div>
          </button>

          {hasChildren && (
            <button
              type="button"
              onClick={(e) => toggleCollapse(node.id, e)}
              aria-label={isCollapsed ? `Mở rộng nhánh ${node.labelVi}` : `Thu gọn nhánh ${node.labelVi}`}
              aria-expanded={!isCollapsed}
              className="absolute -bottom-2.5 left-1/2 z-10 flex h-4 w-4 -translate-x-1/2 items-center justify-center rounded-full border border-[#CBD5E1] bg-[#FFFFFF] text-[#475569] transition-colors hover:border-[#1E3A8A] hover:text-[#1E3A8A] dark:border-[#334155] dark:bg-[#131A26] dark:text-[#94A3B8] dark:hover:border-[#60A5FA] dark:hover:text-[#60A5FA]"
            >
              {isCollapsed ? <ChevronRight className="h-2.5 w-2.5" /> : <ChevronDown className="h-2.5 w-2.5" />}
            </button>
          )}
        </div>

        {hasChildren && !isCollapsed && (
          <div className="flex flex-col items-center">
            <div className="h-6 w-px bg-[#CBD5E1] dark:bg-[#334155]" />
            <div className="flex items-start justify-center">
              {node.children!.map((child, idx) => {
                const count = node.children!.length;
                const isFirst = idx === 0;
                const isLast = idx === count - 1;
                return (
                  <div key={child.id} className="relative flex flex-col items-center px-1 sm:px-1.5">
                    {count > 1 && (
                      <>
                        {!isFirst && (
                          <div className="absolute top-0 right-1/2 left-0 h-px bg-[#CBD5E1] dark:bg-[#334155]" />
                        )}
                        {!isLast && (
                          <div className="absolute top-0 right-0 left-1/2 h-px bg-[#CBD5E1] dark:bg-[#334155]" />
                        )}
                      </>
                    )}
                    <div className="h-5 w-px bg-[#CBD5E1] dark:bg-[#334155]" />
                    {renderTreeNode(child, false)}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="rounded-xl border border-[#E2E6EC] bg-[#FFFFFF] dark:border-[#243044] dark:bg-[#131A26]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E6EC] px-4 py-3 dark:border-[#243044]">
        <div>
          <h3 className="text-sm font-semibold text-[#111827] dark:text-[#F3F4F6]">
            Cây cấu trúc cú pháp (Syntax Parse Tree)
          </h3>
          <p className="text-xs text-[#525B6B] dark:text-[#94A3B8]">
            Nhấn vào từng nút để tô sáng hình vị tương ứng và xem chức năng cú pháp.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Tree / Table segmented switch */}
          <div className="flex items-center rounded-lg bg-[#F1F5F9] p-1 dark:bg-[#0B0F17]">
            <button
              type="button"
              onClick={() => setViewMode('tree')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'tree'
                  ? 'bg-[#FFFFFF] text-[#111827] shadow-sm dark:bg-[#1E293B] dark:text-[#F3F4F6]'
                  : 'text-[#525B6B] hover:text-[#111827] dark:text-[#94A3B8] dark:hover:text-[#F3F4F6]'
              }`}
            >
              <GitBranch className="h-3.5 w-3.5" />
              Tree View
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'table'
                  ? 'bg-[#FFFFFF] text-[#111827] shadow-sm dark:bg-[#1E293B] dark:text-[#F3F4F6]'
                  : 'text-[#525B6B] hover:text-[#111827] dark:text-[#94A3B8] dark:hover:text-[#F3F4F6]'
              }`}
            >
              <TableIcon className="h-3.5 w-3.5" />
              Table View
            </button>
          </div>

          {viewMode === 'tree' && (
            <div className="flex items-center gap-1 border-l border-[#E2E6EC] pl-2 dark:border-[#243044]">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.1).toFixed(2))))}
                aria-label="Thu nhỏ cây cấu trúc"
                className="flex h-7 w-7 items-center justify-center rounded-md border border-[#E2E6EC] text-[#525B6B] hover:bg-[#F3F4F6] dark:border-[#243044] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="w-10 text-center font-mono text-[11px] tabular-nums text-[#525B6B] dark:text-[#94A3B8]">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))}
                aria-label="Phóng to cây cấu trúc"
                className="flex h-7 w-7 items-center justify-center rounded-md border border-[#E2E6EC] text-[#525B6B] hover:bg-[#F3F4F6] dark:border-[#243044] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setZoom(isWideTree ? 0.78 : 1);
                  setCollapsedIds(new Set());
                }}
                aria-label="Đặt lại góc nhìn cây cấu trúc"
                className="flex h-7 w-7 items-center justify-center rounded-md border border-[#E2E6EC] text-[#525B6B] hover:bg-[#F3F4F6] dark:border-[#243044] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {viewMode === 'tree' ? (
        <div className="tree-scroll overflow-x-auto px-3 py-6 text-center">
          <div
            className="inline-block pb-4 align-top transition-all duration-150"
            style={{ zoom }}
          >
            {renderTreeNode(root, true)}
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2E6EC] bg-[#F8F9FB] text-xs font-semibold text-[#525B6B] dark:border-[#243044] dark:bg-[#0B0F17] dark:text-[#94A3B8]">
                <th className="px-4 py-2.5">Cấu trúc cú pháp</th>
                <th className="px-4 py-2.5">Thành phần tiếng Hàn</th>
                <th className="px-4 py-2.5">Nghĩa tiếng Việt</th>
                <th className="px-4 py-2.5">Vai trò trong câu</th>
              </tr>
            </thead>
            <tbody>
              {flatRows.map(({ node, depth }) => {
                const spec = getSyntaxSpec(node.role);
                const highlighted = isNodeHighlighted(node);
                return (
                  <tr
                    key={node.id}
                    onClick={() => onSelectNode(node)}
                    className={`cursor-pointer border-b border-[#E2E6EC] transition-colors last:border-b-0 dark:border-[#243044] ${
                      highlighted
                        ? 'bg-[#1E3A8A]/5 dark:bg-[#60A5FA]/10'
                        : 'hover:bg-[#F8F9FB] dark:hover:bg-[#1C2536]'
                    }`}
                  >
                    <td className="px-4 py-2.5">
                      <div
                        className="flex items-center gap-2 text-xs font-medium"
                        style={{ paddingLeft: `${depth * 16}px` }}
                      >
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-sm"
                          style={{ backgroundColor: spec.hex }}
                          aria-hidden="true"
                        />
                        <span className="font-mono text-[11px] font-semibold text-[#525B6B] dark:text-[#94A3B8]">
                          {spec.shortCode}
                        </span>
                        <span className="text-[#111827] dark:text-[#F3F4F6]">{node.labelVi}</span>
                      </div>
                    </td>
                    <td className="font-korean px-4 py-2.5 font-medium text-[#111827] dark:text-[#F3F4F6]">
                      {node.koreanText}
                    </td>
                    <td className="px-4 py-2.5 text-[#374151] dark:text-[#CBD5E1]">{node.meaningVi}</td>
                    <td className="px-4 py-2.5 text-xs text-[#525B6B] dark:text-[#94A3B8]">
                      {node.functionVi}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
