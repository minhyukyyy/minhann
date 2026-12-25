import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  GitBranch,
  RotateCcw,
  Table2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ArchiveItem,
  GrammarAnalysisItem,
  Morpheme,
  SaveModalDraft,
  SyntaxNode,
  WordAnalysisItem,
} from '../types/hangul';
import { getColorClasses, getSyntaxSpec } from '../utils/colorSystem';

interface ParseTreeViewerProps {
  morphemes: Morpheme[];
  root: SyntaxNode;
  vocabularyList: WordAnalysisItem[];
  grammarList: GrammarAnalysisItem[];
  sentenceOriginal: string;
  sentenceTranslationVi: string;
  archive: ArchiveItem[];
  selectedNodeId: string | null;
  selectedMorphemeId: string | null;
  onSelectNode: (node: SyntaxNode) => void;
  onSelectMorpheme: (morpheme: Morpheme) => void;
  onClearSelection: () => void;
  onRequestSave: (draft: SaveModalDraft) => void;
  onOpenExistingArchive: (item: ArchiveItem) => void;
}

type ViewMode = 'tree' | 'table';

interface TreeBranchNodeProps {
  node: SyntaxNode;
  depth: number;
  isRoot?: boolean;
  isFirst?: boolean;
  isLast?: boolean;
  siblingCount?: number;
  morphemeById: Map<string, Morpheme>;
  selectedNodeId: string | null;
  selectedMorphemeId: string | null;
  collapsedIds: Set<string>;
  onToggleCollapse: (nodeId: string) => void;
  onNodeClick: (node: SyntaxNode) => void;
}

function getShortNodeMeaning(text: string): string {
  const clean = (text || '').trim();
  if (!clean) return '';
  return clean;
}

function TreeBranchNode({
  node,
  depth,
  isRoot = false,
  isFirst = true,
  isLast = true,
  siblingCount = 1,
  morphemeById,
  selectedNodeId,
  selectedMorphemeId,
  collapsedIds,
  onToggleCollapse,
  onNodeClick,
}: TreeBranchNodeProps) {
  const spec = getSyntaxSpec(node.role);
  const children = node.children ?? [];
  const hasChildren = children.length > 0;
  const isCollapsed = collapsedIds.has(node.id);

  const isSelected =
    selectedNodeId === node.id ||
    Boolean(selectedMorphemeId && !hasChildren && node.morphemeIds.includes(selectedMorphemeId));

  const isHighlightedAncestor =
    !isSelected &&
    Boolean(selectedMorphemeId && hasChildren && node.morphemeIds.includes(selectedMorphemeId));

  // If a leaf references a single morpheme, keep the display label compact and accurate
  const linkedMorpheme =
    !hasChildren && node.morphemeIds.length === 1
      ? morphemeById.get(node.morphemeIds[0])
      : undefined;

  const displayKorean = node.koreanText || linkedMorpheme?.text || '';
  const displayMeaning = getShortNodeMeaning(node.meaningVi || linkedMorpheme?.meaningVi || '');
  const shortHeader = `${spec.shortCode} · ${node.labelVi}`;

  return (
    <div
      className={`relative flex flex-col items-center ${isRoot ? '' : 'px-1.5 pt-6'}`}
    >
      {/* Top orthogonal connector lines connecting this child to the parent's horizontal bus */}
      {!isRoot && (
        <>
          {siblingCount > 1 && !isFirst && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-0 right-1/2 h-[1.5px] bg-[#D8C1A8] dark:bg-[#6E5647]"
            />
          )}
          {siblingCount > 1 && !isLast && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-1/2 right-0 h-[1.5px] bg-[#D8C1A8] dark:bg-[#6E5647]"
            />
          )}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-1/2 h-6 w-[1.5px] -translate-x-1/2 bg-[#D8C1A8] dark:bg-[#6E5647]"
          />
        </>
      )}

      {/* Node Card */}
      <div className="relative flex flex-col items-center">
        <button
          type="button"
          onClick={() => onNodeClick(node)}
          aria-pressed={isSelected}
          title={`${shortHeader}\n${displayKorean}${displayMeaning ? `\n${displayMeaning}` : ''}`}
          className={`group relative flex flex-col items-center justify-center rounded-2xl border px-3.5 text-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DD5A28] ${
            isRoot
              ? 'min-w-[260px] max-w-[600px] px-8 py-4'
              : depth === 1
                ? 'min-w-[122px] max-w-[205px] py-2.5'
                : 'min-w-[98px] px-3.5 py-2.5'
          } ${getColorClasses(spec)} ${
            isSelected
              ? 'ring-2 ring-[#DD5A28] ring-offset-2 ring-offset-[#FFFDF9] shadow-md dark:ring-[#FFB76D] dark:ring-offset-[#2E231D]'
              : isHighlightedAncestor
                ? 'ring-1 ring-[#DD5A28]/55 shadow-sm dark:ring-[#FFB76D]/55'
                : 'hover:brightness-[0.97] hover:shadow-xs dark:hover:brightness-110'
          }`}
        >
          <span
            className={`block max-w-full truncate font-sans font-bold tracking-tight opacity-85 ${
              isRoot ? 'text-[12px]' : 'text-[11px] whitespace-nowrap'
            }`}
          >
            {shortHeader}
          </span>
          <span
            className={`font-korean mt-1 block font-bold leading-snug text-[#3A271D] dark:text-[#FDF3E7] ${
              isRoot
                ? 'whitespace-normal text-[18px] sm:text-[20px]'
                : depth === 1
                  ? 'whitespace-nowrap text-[16px]'
                  : 'whitespace-nowrap text-[15px]'
            }`}
          >
            {displayKorean}
          </span>
          {displayMeaning && (
            <span
              className={`mt-1 block max-w-full leading-snug opacity-80 ${
                isRoot
                  ? 'text-[12.5px]'
                  : hasChildren
                    ? 'line-clamp-1 text-[11.5px]'
                    : 'whitespace-nowrap text-[11.5px]'
              }`}
            >
              {displayMeaning}
            </span>
          )}
          {hasChildren && <span className="h-1.5" aria-hidden="true" />}
        </button>

        {/* Bottom circular expand/collapse toggle */}
        {hasChildren && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleCollapse(node.id);
            }}
            aria-label={isCollapsed ? `Mở rộng ${node.labelVi}` : `Thu gọn ${node.labelVi}`}
            aria-expanded={!isCollapsed}
            className="absolute -bottom-3 left-1/2 z-10 flex h-6 w-6 -translate-x-1/2 items-center justify-center rounded-full border border-[#D8C1A8] bg-[#FFFDF9] text-[#8C6B59] shadow-[0_1px_4px_rgba(78,54,41,0.12)] transition-colors hover:bg-[#FEE8DD] hover:text-[#B84A24] dark:border-[#6E5647] dark:bg-[#2E231D] dark:text-[#D8BFA9] dark:hover:bg-[#3A2C24]"
          >
            {isCollapsed ? (
              <ChevronRight className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        )}
      </div>

      {/* Vertical stem + children row */}
      {hasChildren && !isCollapsed && (
        <div className="flex flex-col items-center">
          <div
            aria-hidden="true"
            className="h-9 w-[1.5px] bg-[#D8C1A8] dark:bg-[#6E5647]"
          />
          <div className="flex items-start justify-center">
            {children.map((child, idx) => (
              <TreeBranchNode
                key={child.id}
                node={child}
                depth={depth + 1}
                isFirst={idx === 0}
                isLast={idx === children.length - 1}
                siblingCount={children.length}
                morphemeById={morphemeById}
                selectedNodeId={selectedNodeId}
                selectedMorphemeId={selectedMorphemeId}
                collapsedIds={collapsedIds}
                onToggleCollapse={onToggleCollapse}
                onNodeClick={onNodeClick}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

interface FlatTreeRow {
  node: SyntaxNode;
  depth: number;
}

function flattenSyntaxTree(node: SyntaxNode, depth = 0): FlatTreeRow[] {
  const rows: FlatTreeRow[] = [{ node, depth }];
  if (node.children) {
    for (const child of node.children) {
      rows.push(...flattenSyntaxTree(child, depth + 1));
    }
  }
  return rows;
}

export function ParseTreeViewer({
  morphemes,
  root,
  selectedNodeId,
  selectedMorphemeId,
  onSelectNode,
  onSelectMorpheme,
}: ParseTreeViewerProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('tree');
  const [zoom, setZoom] = useState<number>(1);
  const [fitZoom, setFitZoom] = useState<number>(1);
  const [hasManualZoom, setHasManualZoom] = useState<boolean>(false);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());

  const containerRef = useRef<HTMLDivElement>(null);
  const treeContentRef = useRef<HTMLDivElement>(null);

  const morphemeById = useMemo(() => {
    const map = new Map<string, Morpheme>();
    for (const m of morphemes) map.set(m.id, m);
    return map;
  }, [morphemes]);

  const flatRows = useMemo(() => flattenSyntaxTree(root), [root]);

  // Reset collapse and re-fit when switching to a new sentence
  useEffect(() => {
    setCollapsedIds(new Set());
    setHasManualZoom(false);
  }, [root.id, root.koreanText]);

  const computeFitZoom = useCallback(() => {
    const container = containerRef.current;
    const inner = treeContentRef.current;
    if (!container || !inner) return;
    const availW = container.clientWidth - 32;
    const naturalW = inner.scrollWidth;
    if (availW <= 0 || naturalW <= 0) return;
    const rawFit = Math.min(1, Math.max(0.45, availW / naturalW));
    const rounded = Math.max(0.45, Math.min(1, Math.floor(rawFit * 20) / 20));
    setFitZoom(rounded);
    if (!hasManualZoom) {
      setZoom(rounded);
    }
  }, [hasManualZoom]);

  useEffect(() => {
    if (viewMode !== 'tree') return;
    const raf = requestAnimationFrame(computeFitZoom);
    const onResize = () => computeFitZoom();
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
    };
  }, [viewMode, computeFitZoom, root.id, collapsedIds]);

  const handleToggleCollapse = (nodeId: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) {
        next.delete(nodeId);
      } else {
        next.add(nodeId);
      }
      return next;
    });
  };

  const handleNodeClick = (node: SyntaxNode) => {
    const isLeaf = !node.children || node.children.length === 0;
    if (isLeaf && node.morphemeIds.length === 1) {
      const hit = morphemeById.get(node.morphemeIds[0]);
      if (hit) {
        onSelectMorpheme(hit);
        return;
      }
    }
    onSelectNode(node);
  };

  return (
    <div className="overflow-hidden rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] shadow-[0_8px_28px_-12px_rgba(170,105,91,0.16)] dark:border-[#523E33] dark:bg-[#2E231D]">
      {/* Header matching the warm pastel Tree/Table toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-dashed border-[#EBD8C3] px-5 py-4 sm:px-6 dark:border-[#523E33]">
        <div className="min-w-0">
          <h3 className="text-base font-extrabold text-[#4E3629] sm:text-lg dark:text-[#FDF3E7]">
            Cây cấu trúc cú pháp (Syntax Parse Tree)
          </h3>
          <p className="mt-0.5 text-xs font-medium text-[#735343] sm:text-sm dark:text-[#D8BFA9]">
            Nhấn vào từng nút để tô sáng hình vị tương ứng và xem chức năng cú pháp.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {/* Segmented Tree / Table Toggle */}
          <div
            role="tablist"
            aria-label="Chế độ hiển thị cây cú pháp"
            className="inline-flex items-center rounded-full border border-[#EBD8C3] bg-[#F9E5CC]/55 p-1 dark:border-[#523E33] dark:bg-[#241A15]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'tree'}
              onClick={() => setViewMode('tree')}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold transition-all whitespace-nowrap ${
                viewMode === 'tree'
                  ? 'bg-[#FFFFFF] text-[#B84A24] shadow-[0_2px_8px_-2px_rgba(170,105,91,0.2)] dark:bg-[#523E33] dark:text-[#FFB76D]'
                  : 'text-[#6B4F3E] hover:text-[#4E3629] dark:text-[#D8BFA9] dark:hover:text-[#FDF3E7]'
              }`}
            >
              <GitBranch className="h-3.5 w-3.5" />
              Tree View
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'table'}
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold transition-all whitespace-nowrap ${
                viewMode === 'table'
                  ? 'bg-[#FFFFFF] text-[#B84A24] shadow-[0_2px_8px_-2px_rgba(170,105,91,0.2)] dark:bg-[#523E33] dark:text-[#FFB76D]'
                  : 'text-[#6B4F3E] hover:text-[#4E3629] dark:text-[#D8BFA9] dark:hover:text-[#FDF3E7]'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
              Table View
            </button>
          </div>

          {/* Zoom Controls (shown in Tree View) */}
          {viewMode === 'tree' && (
            <>
              <span aria-hidden="true" className="hidden h-6 w-px bg-[#EBD8C3] sm:inline-block dark:bg-[#523E33]" />
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setHasManualZoom(true);
                    setZoom((z) => Math.max(0.4, Number((z - 0.1).toFixed(2))));
                  }}
                  aria-label="Thu nhỏ sơ đồ"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[#EBD8C3] bg-[#FFFFFF] text-[#6B4F3E] transition-colors hover:bg-[#FEE8DD]/70 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#D8BFA9] dark:hover:bg-[#523E33]"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="w-10 text-center font-mono text-xs font-bold tabular-nums text-[#5C412E] dark:text-[#E8D4C2]">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setHasManualZoom(true);
                    setZoom((z) => Math.min(1.3, Number((z + 0.1).toFixed(2))));
                  }}
                  aria-label="Phóng to sơ đồ"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[#EBD8C3] bg-[#FFFFFF] text-[#6B4F3E] transition-colors hover:bg-[#FEE8DD]/70 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#D8BFA9] dark:hover:bg-[#523E33]"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHasManualZoom(false);
                    setZoom(fitZoom);
                  }}
                  aria-label="Đặt lại tỷ lệ sơ đồ"
                  title="Tự động vừa khung"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[#EBD8C3] bg-[#FFFFFF] text-[#6B4F3E] transition-colors hover:bg-[#FEE8DD]/70 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#D8BFA9] dark:hover:bg-[#523E33]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Tree View Canvas */}
      {viewMode === 'tree' && (
        <div
          ref={containerRef}
          className="tree-scroll overflow-x-auto px-4 py-7 text-center sm:px-6 sm:py-8"
        >
          <div
            ref={treeContentRef}
            className="mx-auto inline-block text-left align-top"
            style={{ zoom }}
          >
            <TreeBranchNode
              node={root}
              depth={0}
              isRoot
              morphemeById={morphemeById}
              selectedNodeId={selectedNodeId}
              selectedMorphemeId={selectedMorphemeId}
              collapsedIds={collapsedIds}
              onToggleCollapse={handleToggleCollapse}
              onNodeClick={handleNodeClick}
            />
          </div>
        </div>
      )}

      {/* Table View */}
      {viewMode === 'table' && (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#EBD8C3] bg-[#F9E5CC]/40 text-xs font-extrabold text-[#5C412E] dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#E8D4C2]">
                <th className="px-5 py-3">Vai trò cú pháp</th>
                <th className="px-4 py-3">Tiếng Hàn</th>
                <th className="px-4 py-3">Nghĩa</th>
                <th className="px-5 py-3">Chức năng</th>
              </tr>
            </thead>
            <tbody>
              {flatRows.map(({ node, depth }) => {
                const spec = getSyntaxSpec(node.role);
                const hasChildren = Boolean(node.children?.length);
                const isSelected =
                  selectedNodeId === node.id ||
                  Boolean(
                    selectedMorphemeId &&
                      !hasChildren &&
                      node.morphemeIds.includes(selectedMorphemeId)
                  );
                return (
                  <tr
                    key={node.id}
                    onClick={() => handleNodeClick(node)}
                    className={`cursor-pointer border-b border-[#EBD8C3]/65 transition-colors last:border-b-0 dark:border-[#523E33]/80 ${
                      isSelected
                        ? 'bg-[#FEE8DD]/65 dark:bg-[#523E33]/65'
                        : 'hover:bg-[#F9E5CC]/25 dark:hover:bg-[#3A2C24]/55'
                    }`}
                  >
                    <td className="px-5 py-2.5">
                      <div
                        className="flex items-center gap-1.5"
                        style={{ paddingLeft: `${depth * 18}px` }}
                      >
                        {depth > 0 && (
                          <span aria-hidden="true" className="text-xs text-[#C7B09B] dark:text-[#7A6252]">
                            └
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap ${getColorClasses(
                            spec
                          )}`}
                        >
                          {spec.shortCode} · {node.labelVi}
                        </span>
                      </div>
                    </td>
                    <td className="font-korean px-4 py-2.5 font-bold text-[#4E3629] dark:text-[#FDF3E7]">
                      {node.koreanText}
                    </td>
                    <td className="px-4 py-2.5 text-xs font-semibold text-[#5C412E] dark:text-[#E8D4C2]">
                      {node.meaningVi}
                    </td>
                    <td className="px-5 py-2.5 text-xs text-[#735343] dark:text-[#D8BFA9]">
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
