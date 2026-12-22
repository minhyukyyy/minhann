import { Morpheme, POSCategory, SyntaxNode, SyntaxRole } from '../types/hangul';

export interface MorphemeColumn {
  morpheme: Morpheme;
  index: number;
  x: number;
  width: number;
  cx: number;
}

export interface SurfaceSpan {
  surfaceIndex: number;
  surfaceWord: string;
  x1: number;
  x2: number;
  cx: number;
}

export interface BracketConnector {
  id: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  path: string;
  stroke: string;
}

export interface PhraseBox {
  node: SyntaxNode;
  x: number; // left edge of pill
  y: number; // top edge of pill
  width: number;
  height: number;
  cx: number;
  dotY: number;
  dotColor: string;
  dotVariant: 'orange_minus' | 'teal_ring';
  strokeColor: string;
  pillBgLight: string;
  pillTextLight: string;
  pillBgDark: string;
  pillTextDark: string;
  label: string;
}

export interface TreeLayoutResult {
  width: number;
  height: number;
  morphemeHeaderY: number;
  morphemeRowBottomY: number;
  columns: MorphemeColumn[];
  surfaceSpans: SurfaceSpan[];
  connectors: BracketConnector[];
  phraseBoxes: PhraseBox[];
}

export const MORPHEME_TOP_Y = 62;
export const MORPHEME_BOTTOM_Y = 184;
export const PILL_HEIGHT = 26;
const LEVEL_VERTICAL_STEP = 58;
const SIDE_PADDING = 18;
const COLUMN_GAP = 8;

export function isGrammaticalPos(pos: POSCategory): boolean {
  return pos === 'particle' || pos === 'ending' || pos === 'affix';
}

export function getShortMeaning(meaningVi: string): string {
  const cleaned = meaningVi.trim();
  if (!cleaned) return '';
  const firstPart = cleaned.split(/[;(]/)[0].trim();
  if (firstPart.length <= 24) return firstPart;
  const sliced = firstPart.slice(0, 24);
  const lastSpace = sliced.lastIndexOf(' ');
  const trimmed = lastSpace >= 10 ? sliced.slice(0, lastSpace) : sliced;
  return `${trimmed.trim()}…`;
}

export function getPhraseStyle(role: SyntaxRole, depth: number): {
  strokeColor: string;
  dotColor: string;
  dotVariant: 'orange_minus' | 'teal_ring';
  pillBgLight: string;
  pillTextLight: string;
  pillBgDark: string;
  pillTextDark: string;
} {
  if (role === 'root') {
    return {
      strokeColor: '#7A7672',
      dotColor: '#2E9E93',
      dotVariant: 'teal_ring',
      pillBgLight: '#EFECE8',
      pillTextLight: '#5C554E',
      pillBgDark: '#473930',
      pillTextDark: '#F2E5D7',
    };
  }
  if (role === 'topic' || role === 'subject' || role === 'object' || role === 'complement') {
    return {
      strokeColor: '#3B82F6',
      dotColor: depth % 2 === 0 ? '#2E9E93' : '#F97940',
      dotVariant: depth % 2 === 0 ? 'teal_ring' : 'orange_minus',
      pillBgLight: '#DCEBFF',
      pillTextLight: '#1D5EBB',
      pillBgDark: '#26415C',
      pillTextDark: '#B8DBFF',
    };
  }
  if (role === 'adverbial' || role === 'loc_time' || role === 'connector') {
    return {
      strokeColor: '#A86E2E',
      dotColor: '#2E9E93',
      dotVariant: 'teal_ring',
      pillBgLight: '#F6EAD9',
      pillTextLight: '#8E5820',
      pillBgDark: '#4A3623',
      pillTextDark: '#F2C994',
    };
  }
  if (role === 'predicate' || role === 'subordinate') {
    return {
      strokeColor: '#E86258',
      dotColor: depth % 2 === 0 ? '#2E9E93' : '#F97940',
      dotVariant: depth % 2 === 0 ? 'teal_ring' : 'orange_minus',
      pillBgLight: '#FCE5E3',
      pillTextLight: '#BE3F35',
      pillBgDark: '#4E2926',
      pillTextDark: '#FFC4BE',
    };
  }
  return {
    strokeColor: '#D98B5F',
    dotColor: '#F97940',
    dotVariant: 'orange_minus',
    pillBgLight: '#FEE8DD',
    pillTextLight: '#B84A24',
    pillBgDark: '#4A3124',
    pillTextDark: '#FFCBB0',
  };
}

function estimateColumnWidth(m: Morpheme): number {
  const shortMeaning = getShortMeaning(m.meaningVi);
  const longestChars = Math.max(
    m.text.length * 1.9,
    shortMeaning.length * 0.72,
    (m.posLabelVi || '').length * 0.7
  );
  return Math.min(126, Math.max(70, Math.round(longestChars * 7.6 + 16)));
}

function estimatePillWidth(label: string): number {
  return Math.min(180, Math.max(72, Math.round(label.length * 7.2 + 26)));
}

function buildCurvedPath(fromX: number, fromY: number, toX: number, toY: number): string {
  const dx = toX - fromX;
  const dy = toY - fromY;
  if (Math.abs(dx) < 3) {
    return `M ${fromX} ${fromY} L ${toX} ${toY}`;
  }
  const r = Math.min(14, Math.abs(dx) / 2, Math.max(6, dy - 6));
  const dir = dx > 0 ? 1 : -1;
  return `M ${fromX} ${fromY} L ${fromX} ${toY - r} Q ${fromX} ${toY} ${fromX + dir * r} ${toY} L ${toX} ${toY}`;
}

export function getShortPhraseLabel(node: SyntaxNode): string {
  if (node.role === 'root') return 'Câu';
  const raw = node.labelVi.trim();
  if (!raw) return 'Cụm từ';
  const cleaned = raw.replace(/\s*\(.*?\)\s*/g, '').trim();
  return cleaned || raw;
}

/**
 * Computes a bottom-up curved bracket syntax diagram layout inspired by Mirinae.io:
 * - Row 1: Surface word groups separated by thin horizontal rules
 * - Row 2: Morphemes + short Vietnamese meaning + POS label
 * - Bottom section: Curved orthogonal brackets merging phrases bottom-up into pill badges
 */
export function computeSentenceTreeLayout(
  morphemes: Morpheme[],
  root: SyntaxNode
): TreeLayoutResult {
  let cursorX = SIDE_PADDING;
  const columns: MorphemeColumn[] = morphemes.map((morpheme, index) => {
    const width = estimateColumnWidth(morpheme);
    const col: MorphemeColumn = {
      morpheme,
      index,
      x: cursorX,
      width,
      cx: cursorX + width / 2,
    };
    cursorX += width + COLUMN_GAP;
    return col;
  });

  const totalWidth = Math.max(520, cursorX - COLUMN_GAP + SIDE_PADDING);

  // Build contiguous surface word spans
  const surfaceSpans: SurfaceSpan[] = [];
  for (const col of columns) {
    const last = surfaceSpans[surfaceSpans.length - 1];
    if (last && last.surfaceIndex === col.morpheme.surfaceIndex) {
      last.x2 = col.x + col.width;
      last.cx = (last.x1 + last.x2) / 2;
    } else {
      surfaceSpans.push({
        surfaceIndex: col.morpheme.surfaceIndex,
        surfaceWord: col.morpheme.surfaceWord,
        x1: col.x,
        x2: col.x + col.width,
        cx: col.cx,
      });
    }
  }

  const colById = new Map<string, MorphemeColumn>();
  for (const col of columns) {
    colById.set(col.morpheme.id, col);
  }

  const connectors: BracketConnector[] = [];
  const phraseBoxes: PhraseBox[] = [];

  interface Anchor {
    cx: number;
    bottomY: number;
    level: number;
    minX: number;
    maxX: number;
  }

  const getLeafAnchor = (morphemeIds: string[]): Anchor | null => {
    const matched = morphemeIds
      .map((id) => colById.get(id))
      .filter((c): c is MorphemeColumn => Boolean(c));
    if (matched.length === 0) return null;
    const minX = Math.min(...matched.map((c) => c.cx));
    const maxX = Math.max(...matched.map((c) => c.cx));
    return {
      cx: (minX + maxX) / 2,
      bottomY: MORPHEME_BOTTOM_Y,
      level: 0,
      minX,
      maxX,
    };
  };

  const placeNode = (node: SyntaxNode, depth: number, isRootNode: boolean): Anchor | null => {
    const children = node.children ?? [];

    // Single-morpheme leaf node anchors directly to its morpheme column (unless it's root)
    if (!isRootNode && children.length === 0 && node.morphemeIds.length <= 1) {
      return getLeafAnchor(node.morphemeIds);
    }

    let childAnchors: Anchor[] = [];
    if (children.length > 0) {
      for (const ch of children) {
        const a = placeNode(ch, depth + 1, false);
        if (a) childAnchors.push(a);
      }
    } else if (node.morphemeIds.length > 1) {
      // Multi-morpheme leaf without children: connect its morphemes directly
      childAnchors = node.morphemeIds
        .map((id) => colById.get(id))
        .filter((c): c is MorphemeColumn => Boolean(c))
        .map((c) => ({
          cx: c.cx,
          bottomY: MORPHEME_BOTTOM_Y,
          level: 0,
          minX: c.cx,
          maxX: c.cx,
        }));
    }

    if (childAnchors.length === 0) {
      return getLeafAnchor(node.morphemeIds);
    }

    // If a non-root node only wraps a single child anchor, pass it upward cleanly
    if (!isRootNode && childAnchors.length === 1) {
      return childAnchors[0];
    }

    const maxChildLevel = Math.max(...childAnchors.map((a) => a.level));
    const maxChildBottomY = Math.max(...childAnchors.map((a) => a.bottomY));
    const minX = Math.min(...childAnchors.map((a) => a.minX));
    const maxX = Math.max(...childAnchors.map((a) => a.maxX));
    const cx = (minX + maxX) / 2;

    const dotY = maxChildBottomY + (maxChildLevel === 0 ? 34 : 30);
    const pillTopY = dotY + 14;
    const label = getShortPhraseLabel(node);
    const pillWidth = estimatePillWidth(label);
    const pillLeftX = Math.max(8, Math.min(totalWidth - pillWidth - 8, cx - pillWidth / 2));

    const style = getPhraseStyle(node.role, depth);

    childAnchors.forEach((a, idx) => {
      connectors.push({
        id: `${node.id}-c-${idx}`,
        fromX: a.cx,
        fromY: a.bottomY,
        toX: cx,
        toY: dotY,
        path: buildCurvedPath(a.cx, a.bottomY, cx, dotY),
        stroke: style.strokeColor,
      });
    });

    phraseBoxes.push({
      node,
      x: pillLeftX,
      y: pillTopY,
      width: pillWidth,
      height: PILL_HEIGHT,
      cx,
      dotY,
      dotColor: style.dotColor,
      dotVariant: style.dotVariant,
      strokeColor: style.strokeColor,
      pillBgLight: style.pillBgLight,
      pillTextLight: style.pillTextLight,
      pillBgDark: style.pillBgDark,
      pillTextDark: style.pillTextDark,
      label,
    });

    return {
      cx,
      bottomY: pillTopY + PILL_HEIGHT,
      level: maxChildLevel + 1,
      minX,
      maxX,
    };
  };

  const rootAnchor = placeNode(root, 0, true);
  const maxBoxBottom = phraseBoxes.reduce(
    (max, b) => Math.max(max, b.y + b.height),
    rootAnchor?.bottomY ?? MORPHEME_BOTTOM_Y + LEVEL_VERTICAL_STEP
  );

  return {
    width: totalWidth,
    height: maxBoxBottom + 24,
    morphemeHeaderY: MORPHEME_TOP_Y,
    morphemeRowBottomY: MORPHEME_BOTTOM_Y,
    columns,
    surfaceSpans,
    connectors,
    phraseBoxes,
  };
}
