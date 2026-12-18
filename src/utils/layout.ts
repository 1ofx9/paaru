import dagre from '@dagrejs/dagre';
import type { Edge, Node } from '@xyflow/react';
import type { AniListMedia, AnimeNodeData, GraphFilterOptions, RelationType, ViewMode } from '../types/anime';
import type { RawEdge } from '../api/crawler';
import type { SuiteMode } from '../types/media';
import type { EdgeRouteType } from '../components/AnimeEdge';

export const NODE_WIDTH = 268;
export const NODE_HEIGHT = 90;
export const POSTER_NODE_WIDTH = 80;
export const POSTER_NODE_HEIGHT = 120;

const START_X = 80;
const START_Y = 160;
const BAND_GAP = 124;
const GRID_COL_GAP = 44;
const GRID_ROW_GAP = 32;
const DENSE_LEAF_THRESHOLD = 6;

export interface LayoutResult {
  nodes: Node<AnimeNodeData>[];
  edges: Edge[];
}

function getMediaTimestamp(media: { seasonYear?: number | null; startDate?: { year?: number | null; month?: number | null; day?: number | null } | null }): number {
  const year = media.seasonYear || media.startDate?.year || 9999;
  const month = media.startDate?.month || 1;
  const day = media.startDate?.day || 1;
  return year * 10000 + month * 100 + day;
}

function getRelationPriority(t: string): number {
  switch (t) {
    case 'SEQUEL':
    case 'PREQUEL':
      return 10;
    case 'SIDE_STORY':
    case 'SPIN_OFF':
      return 7;
    case 'ALTERNATIVE':
      return 5;
    case 'PARENT':
      return 3;
    default:
      return 1;
  }
}

function isCanonEdge(type: string): boolean {
  return type === 'SEQUEL' || type === 'PREQUEL';
}

export function filterTimelineGraph<T extends AniListMedia>(
  mediaMap: Map<string, T>,
  rawEdges: RawEdge[],
  filters: GraphFilterOptions,
  applyUnwatchedFilter = false
): { mediaMap: Map<string, T>; rawEdges: RawEdge[] } {
  const filteredMediaMap = new Map(mediaMap);
  let filteredEdges = [...rawEdges];

  if (filters.hideSpecials) {
    filteredMediaMap.forEach((media, key) => {
      const fmt = media.format?.toUpperCase();
      if (fmt === 'SPECIAL' || fmt === 'MUSIC') {
        filteredMediaMap.delete(key);
      }
    });
  }

  if (filters.releasedOnly) {
    const currentYear = new Date().getFullYear();
    filteredMediaMap.forEach((media, key) => {
      const isFutureYear = Boolean(media.seasonYear && media.seasonYear > currentYear);
      const isUnreleasedStatus = media.status === 'NOT_YET_RELEASED';
      if (isFutureYear || isUnreleasedStatus) {
        filteredMediaMap.delete(key);
      }
    });
  }

  if (filters.hideSpinOffs) {
    filteredEdges = filteredEdges.filter(
      (e) => e.type !== 'SPIN_OFF' && e.type !== 'SIDE_STORY'
    );
  }

  if (filters.mainStoryOnly) {
    filteredEdges = filteredEdges.filter(
      (e) => e.type === 'SEQUEL' || e.type === 'PREQUEL'
    );
  }

  const connectedNodeKeys = new Set<string>();
  filteredEdges.forEach((e) => {
    if (filteredMediaMap.has(e.source) && filteredMediaMap.has(e.target)) {
      connectedNodeKeys.add(e.source);
      connectedNodeKeys.add(e.target);
    }
  });

  if ((filters.mainStoryOnly || filters.hideSpinOffs) && connectedNodeKeys.size > 0) {
    filteredMediaMap.forEach((_, key) => {
      if (!connectedNodeKeys.has(key) && filteredMediaMap.size > 1) {
        filteredMediaMap.delete(key);
      }
    });
  }

  if (applyUnwatchedFilter && filters.unwatchedOnly) {
    const hasUnwatched = Array.from(filteredMediaMap.values()).some(
      (m) => (m as unknown as AnimeNodeData).watchStatus !== 'COMPLETED'
    );
    if (hasUnwatched) {
      filteredMediaMap.forEach((media, key) => {
        if ((media as unknown as AnimeNodeData).watchStatus === 'COMPLETED') {
          filteredMediaMap.delete(key);
        }
      });
    }
  }

  const validEdges = filteredEdges.filter(
    (e) => filteredMediaMap.has(e.source) && filteredMediaMap.has(e.target)
  );

  return { mediaMap: filteredMediaMap, rawEdges: validEdges };
}

function breakGraphCycles(edges: RawEdge[]): RawEdge[] {
  const sorted = [...edges].sort((a, b) => getRelationPriority(b.type) - getRelationPriority(a.type));
  const adj = new Map<string, string[]>();
  const acyclic: RawEdge[] = [];

  const reaches = (from: string, to: string): boolean => {
    if (from === to) return true;
    const visited = new Set<string>([from]);
    const queue = [from];
    let head = 0;
    while (head < queue.length) {
      const curr = queue[head++];
      for (const next of adj.get(curr) || []) {
        if (next === to) return true;
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }
    return false;
  };

  for (const edge of sorted) {
    if (reaches(edge.target, edge.source)) {
      continue;
    }
    if (!adj.has(edge.source)) adj.set(edge.source, []);
    adj.get(edge.source)!.push(edge.target);
    acyclic.push(edge);
  }

  return acyclic;
}

function reduceRedundantEdges(acyclicEdges: RawEdge[]): RawEdge[] {
  const canonAdj = new Map<string, string[]>();
  const fullAdj = new Map<string, string[]>();

  for (const edge of acyclicEdges) {
    if (!fullAdj.has(edge.source)) fullAdj.set(edge.source, []);
    fullAdj.get(edge.source)!.push(edge.target);

    if (isCanonEdge(edge.type)) {
      if (!canonAdj.has(edge.source)) canonAdj.set(edge.source, []);
      canonAdj.get(edge.source)!.push(edge.target);
    }
  }

  function hasAlternativePath(adj: Map<string, string[]>, from: string, to: string): boolean {
    const initialNeighbors = adj.get(from);
    if (!initialNeighbors || initialNeighbors.length <= 1) return false;

    const visited = new Set<string>();
    const queue: string[] = [];

    for (const n of initialNeighbors) {
      if (n !== to) {
        visited.add(n);
        queue.push(n);
      }
    }

    let head = 0;
    while (head < queue.length) {
      const curr = queue[head++];
      if (curr === to) return true;

      for (const next of adj.get(curr) || []) {
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }
    return false;
  }

  return acyclicEdges.filter((edge) => {
    if (isCanonEdge(edge.type)) {
      return !hasAlternativePath(canonAdj, edge.source, edge.target);
    }
    return !hasAlternativePath(fullAdj, edge.source, edge.target);
  });
}

function computeColsPerBand(
  totalCols: number,
  maxNaturalColItems: number,
  _nodeWidth: number,
  _nodeHeight: number,
  _ranksep: number,
  _nodesep: number,
  viewMode: ViewMode
): number {
  // Keep graphs in a unified organic left-to-right flow like Bakemonogatari Release / GoT / LOTR.
  // Only wrap extreme 18+ column flat chains so they don't stretch off into infinity.
  if (totalCols < 18 || maxNaturalColItems >= 3) return totalCols;

  const maxLinearCols = viewMode === 'compact' ? 9 : 7;
  const numBands = Math.ceil(totalCols / maxLinearCols);
  return Math.ceil(totalCols / numBands);
}

function computeGridColumns(
  leafCount: number,
  nodeWidth: number,
  nodeHeight: number,
  viewMode: ViewMode,
  targetBandCols: number
): number {
  const minAllowed = viewMode === 'compact' ? 6 : 5;
  const maxAllowed = viewMode === 'compact' ? Math.max(9, targetBandCols) : Math.max(7, targetBandCols);
  const rawCols = Math.round(
    Math.sqrt((leafCount * 2.6 * (nodeHeight + GRID_ROW_GAP)) / (nodeWidth + GRID_COL_GAP))
  );
  return Math.max(Math.min(leafCount, minAllowed), Math.min(leafCount, maxAllowed, Math.max(rawCols, 1)));
}

/**
 * Checks whether a forward edge's default horizontal Bezier collides with any intermediate
 * node cards and, if so, selects the nearest collision-free vertical lane (preferring open
 * interior gaps between stacked rows over tall outer arches).
 */
function findCurveClearLane(
  sourceKey: string,
  targetKey: string,
  srcPos: { x: number; y: number },
  tgtPos: { x: number; y: number },
  nodeWidth: number,
  nodeHeight: number,
  positions: Map<string, { x: number; y: number }>
): number | undefined {
  const srcRight = srcPos.x + nodeWidth;
  const tgtLeft = tgtPos.x;
  const srcY = srcPos.y + nodeHeight / 2;
  const tgtY = tgtPos.y + nodeHeight / 2;

  const spanNodes: { x: number; y: number }[] = [];
  for (const [midKey, midPos] of positions.entries()) {
    if (midKey === sourceKey || midKey === targetKey) continue;
    if (midPos.x + nodeWidth > srcRight + 4 && midPos.x < tgtLeft - 4) {
      spanNodes.push(midPos);
    }
  }
  if (spanNodes.length === 0) return undefined;

  const collides = (cp1X: number, cp1Y: number, cp2X: number, cp2Y: number): boolean => {
    for (let step = 2; step <= 48; step++) {
      const t = step / 50;
      const mt = 1 - t;
      const mt2 = mt * mt;
      const t2 = t * t;
      const a = mt2 * mt;
      const b = 3 * mt2 * t;
      const c = 3 * mt * t2;
      const d = t2 * t;
      const x = a * srcRight + b * cp1X + c * cp2X + d * tgtLeft;
      const y = a * srcY + b * cp1Y + c * cp2Y + d * tgtY;

      for (const n of spanNodes) {
        if (x >= n.x - 6 && x <= n.x + nodeWidth + 6 && y >= n.y - 8 && y <= n.y + nodeHeight + 8) {
          return true;
        }
      }
    }
    return false;
  };

  const dx = tgtLeft - srcRight;
  if (!collides(srcRight + dx * 0.35, srcY, tgtLeft - dx * 0.35, tgtY)) {
    return undefined;
  }

  const intervals = spanNodes
    .map((n) => ({ top: n.y, bottom: n.y + nodeHeight }))
    .sort((a, b) => a.top - b.top);
  const merged: { top: number; bottom: number }[] = [];
  for (const iv of intervals) {
    const prev = merged[merged.length - 1];
    if (prev && iv.top < prev.bottom + 24) {
      prev.bottom = Math.max(prev.bottom, iv.bottom);
    } else {
      merged.push({ ...iv });
    }
  }

  const avgY = (srcY + tgtY) / 2;
  const candidates: number[] = [
    merged[0].top - 24,
    merged[merged.length - 1].bottom + 24,
  ];
  for (let i = 0; i < merged.length - 1; i++) {
    candidates.push((merged[i].bottom + merged[i + 1].top) / 2);
  }
  candidates.sort((a, b) => Math.abs(a - avgY) - Math.abs(b - avgY));

  const cp1X = srcRight + dx * 0.25;
  const cp2X = tgtLeft - dx * 0.25;
  for (const laneY of candidates) {
    const ctrlY = avgY + (laneY - avgY) / 0.75;
    if (!collides(cp1X, ctrlY, cp2X, ctrlY)) {
      return laneY;
    }
  }

  return Math.abs(merged[merged.length - 1].bottom + 24 - avgY) <= Math.abs(merged[0].top - 24 - avgY)
    ? merged[merged.length - 1].bottom + 24
    : merged[0].top - 24;
}

export function buildDagreLayout(
  mediaMap: Map<string, AnimeNodeData>,
  rawEdges: RawEdge[],
  filters: GraphFilterOptions,
  viewMode: ViewMode = 'detailed',
  suiteMode: SuiteMode = 'anime',
  rootNodeKey?: string | null
): LayoutResult {
  const { mediaMap: filteredMediaMap, rawEdges: validEdges } = filterTimelineGraph(
    mediaMap,
    rawEdges,
    filters,
    true
  );

  const nodeWidth = viewMode === 'compact' ? POSTER_NODE_WIDTH : NODE_WIDTH;
  const nodeHeight = viewMode === 'compact' ? POSTER_NODE_HEIGHT : NODE_HEIGHT;
  const nodesep = viewMode === 'compact' ? 34 : 44;
  const ranksep = viewMode === 'compact' ? 68 : 90;

  const orderMode = filters.orderMode || 'chronological';
  const pairEdges = new Map<string, RawEdge>();

  for (const edge of validEdges) {
    let source = edge.source;
    let target = edge.target;
    const type = edge.type;

    if (source === target) continue;

    const mediaA = filteredMediaMap.get(source);
    const mediaB = filteredMediaMap.get(target);
    if (!mediaA || !mediaB) continue;

    const timeA = getMediaTimestamp(mediaA);
    const timeB = getMediaTimestamp(mediaB);

    if (orderMode === 'release' && timeB < timeA) {
      source = edge.target;
      target = edge.source;
    }

    const pairKey = source < target ? `${source}|${target}` : `${target}|${source}`;
    const existing = pairEdges.get(pairKey);

    if (!existing || getRelationPriority(type) > getRelationPriority(existing.type)) {
      pairEdges.set(pairKey, { source, target, type });
    }
  }

  const normalizedEdges = breakGraphCycles(Array.from(pairEdges.values()));
  const reducedEdges = reduceRedundantEdges(normalizedEdges);

  const canonNodeKeys = new Set<string>();
  if (rootNodeKey) canonNodeKeys.add(rootNodeKey);
  reducedEdges.forEach((e) => {
    if (isCanonEdge(e.type)) {
      canonNodeKeys.add(e.source);
      canonNodeKeys.add(e.target);
    }
  });

  const formatPriority = (key: string, media?: AnimeNodeData): number => {
    if (!media) return 2;
    const fmt = media.format?.toUpperCase();
    if (fmt === 'MOVIE') return 0;
    const isCanon = canonNodeKeys.has(key);
    if (fmt === 'TV' && isCanon) return 1;
    return 2;
  };

  // Separate dense non-canon pure-leaf clusters (>= 6 leaves off one parent) so Dagre doesn't build 25-row vertical towers
  const inDegree = new Map<string, number>();
  const outDegree = new Map<string, number>();
  reducedEdges.forEach((e) => {
    outDegree.set(e.source, (outDegree.get(e.source) || 0) + 1);
    inDegree.set(e.target, (inDegree.get(e.target) || 0) + 1);
  });

  const candidateLeavesByParent = new Map<string, string[]>();
  reducedEdges.forEach((e) => {
    if (
      !isCanonEdge(e.type) &&
      (inDegree.get(e.target) || 0) === 1 &&
      (outDegree.get(e.target) || 0) === 0
    ) {
      if (!candidateLeavesByParent.has(e.source)) {
        candidateLeavesByParent.set(e.source, []);
      }
      candidateLeavesByParent.get(e.source)!.push(e.target);
    }
  });

  const denseLeafClusters = new Map<string, string[]>();
  const extractedLeafKeys = new Set<string>();

  candidateLeavesByParent.forEach((leafKeys, parentKey) => {
    if (leafKeys.length >= DENSE_LEAF_THRESHOLD) {
      const sorted = [...leafKeys].sort((a, b) => {
        const mA = filteredMediaMap.get(a);
        const mB = filteredMediaMap.get(b);
        return getMediaTimestamp(mA!) - getMediaTimestamp(mB!);
      });
      denseLeafClusters.set(parentKey, sorted);
      sorted.forEach((k) => extractedLeafKeys.add(k));
    }
  });

  const mainNodeKeys = Array.from(filteredMediaMap.keys()).filter((k) => !extractedLeafKeys.has(k));
  const mainEdges = reducedEdges.filter(
    (e) => !extractedLeafKeys.has(e.source) && !extractedLeafKeys.has(e.target)
  );

  const g = new dagre.graphlib.Graph({ multigraph: true });
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir: 'LR',
    nodesep,
    ranksep,
    ranker: 'network-simplex',
  });

  mainNodeKeys.forEach((key) => {
    g.setNode(key, { width: nodeWidth, height: nodeHeight });
  });

  const sideStoriesByParent = new Map<string, Array<{ edge: RawEdge; media: AnimeNodeData }>>();
  const spineEdges: RawEdge[] = [];

  // Build quick canon parent/child lookup so shared-spine ALTERNATIVE siblings (e.g. Mugen Movie vs Mugen TV)
  // stack vertically in the same column instead of stretching inline and forcing skip-rank arches.
  const canonParentsOf = new Map<string, Set<string>>();
  const canonChildrenOf = new Map<string, Set<string>>();
  mainEdges.forEach((e) => {
    if (isCanonEdge(e.type)) {
      if (!canonParentsOf.has(e.target)) canonParentsOf.set(e.target, new Set());
      canonParentsOf.get(e.target)!.add(e.source);
      if (!canonChildrenOf.has(e.source)) canonChildrenOf.set(e.source, new Set());
      canonChildrenOf.get(e.source)!.add(e.target);
    }
  });

  const sharesCanonNeighbor = (a: string, b: string): boolean => {
    const parentsA = canonParentsOf.get(a);
    const parentsB = canonParentsOf.get(b);
    if (parentsA && parentsB) {
      for (const p of parentsA) {
        if (parentsB.has(p)) return true;
      }
    }
    const childrenA = canonChildrenOf.get(a);
    const childrenB = canonChildrenOf.get(b);
    if (childrenA && childrenB) {
      for (const c of childrenA) {
        if (childrenB.has(c)) return true;
      }
    }
    return false;
  };

  mainEdges.forEach((e) => {
    if (!isCanonEdge(e.type)) {
      if (e.type === 'ALTERNATIVE' && sharesCanonNeighbor(e.source, e.target)) {
        return;
      }
      if (!sideStoriesByParent.has(e.source)) sideStoriesByParent.set(e.source, []);
      const targetMedia = filteredMediaMap.get(e.target);
      if (targetMedia) sideStoriesByParent.get(e.source)!.push({ edge: e, media: targetMedia });
    } else {
      spineEdges.push(e);
    }
  });

  spineEdges.forEach((edge, idx) => {
    try {
      g.setEdge(
        edge.source,
        edge.target,
        { width: 25, height: 25, weight: 25, minlen: 1 },
        `spine_${idx}`
      );
    } catch (err) {
      console.warn('Dagre spine edge warning:', err);
    }
  });

  let sideEdgeCounter = 0;
  sideStoriesByParent.forEach((items, parentKey) => {
    items.sort((a, b) => getMediaTimestamp(a.media) - getMediaTimestamp(b.media));

    items.forEach((item) => {
      try {
        g.setEdge(
          parentKey,
          item.edge.target,
          { width: 20, height: 20, weight: 1, minlen: 1 },
          `side_${sideEdgeCounter++}`
        );
      } catch (err) {
        console.warn('Dagre side edge warning:', err);
      }
    });
  });

  try {
    dagre.layout(g);
  } catch (err) {
    console.warn('Dagre layout fallback:', err);
  }

  // Group main nodes into ordered rank columns by Dagre X
  const rankBuckets = new Map<number, Array<{ key: string; dagreY: number }>>();
  mainNodeKeys.forEach((key) => {
    const meta = g.node(key);
    const x = meta && Number.isFinite(meta.x) ? Math.round(meta.x / 10) * 10 : 0;
    const y = meta && Number.isFinite(meta.y) ? meta.y : 0;
    if (!rankBuckets.has(x)) rankBuckets.set(x, []);
    rankBuckets.get(x)!.push({ key, dagreY: y });
  });

  const sortedCols = Array.from(rankBuckets.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([, items]) => {
      items.sort((a, b) => {
        if (Math.abs(a.dagreY - b.dagreY) > 1) {
          return a.dagreY - b.dagreY;
        }
        const mA = filteredMediaMap.get(a.key);
        const mB = filteredMediaMap.get(b.key);
        const pA = formatPriority(a.key, mA);
        const pB = formatPriority(b.key, mB);
        if (pA !== pB) return pA - pB;
        return getMediaTimestamp(mA!) - getMediaTimestamp(mB!);
      });
      return items;
    });

  const slotHeight = nodeHeight + nodesep;
  const colStep = nodeWidth + ranksep;
  const totalCols = Math.max(sortedCols.length, 1);
  const maxNaturalColItems = Math.max(...sortedCols.map((c) => c.length), 1);
  const colsPerBand = computeColsPerBand(
    totalCols,
    maxNaturalColItems,
    nodeWidth,
    nodeHeight,
    ranksep,
    nodesep,
    viewMode
  );
  const numBands = Math.ceil(totalCols / colsPerBand);

  const finalPositions = new Map<string, { x: number; y: number }>();
  const bandOfNode = new Map<string, number>();
  const bandBottomY = new Map<number, number>();
  const leafGridRouteInfo = new Map<string, { parentKey: string; gutterTopY: number }>();
  const orderedNodeKeys: string[] = [];

  let currentBandTopY = START_Y;
  let maxBandColsUsed = 1;
  const orderedDenseParents: string[] = [];

  for (let b = 0; b < numBands; b++) {
    const bandCols = sortedCols.slice(b * colsPerBand, (b + 1) * colsPerBand);
    maxBandColsUsed = Math.max(maxBandColsUsed, bandCols.length);

    let minDagreY = Infinity;
    bandCols.forEach((items) => {
      items.forEach((item) => {
        minDagreY = Math.min(minDagreY, item.dagreY);
      });
    });
    if (!Number.isFinite(minDagreY)) {
      minDagreY = 0;
    }

    let bandMaxBottom = currentBandTopY + nodeHeight;

    bandCols.forEach((items, localColIdx) => {
      const colX = START_X + localColIdx * colStep;
      let prevNodeY = -Infinity;

      items.forEach((item) => {
        let nodeY = currentBandTopY + (item.dagreY - minDagreY);
        if (nodeY < prevNodeY + slotHeight) {
          nodeY = prevNodeY + slotHeight;
        }
        prevNodeY = nodeY;
        bandMaxBottom = Math.max(bandMaxBottom, nodeY + nodeHeight);

        finalPositions.set(item.key, {
          x: colX,
          y: nodeY,
        });
        bandOfNode.set(item.key, b);
        orderedNodeKeys.push(item.key);
        if (denseLeafClusters.has(item.key)) {
          orderedDenseParents.push(item.key);
        }
      });
    });

    bandBottomY.set(b, bandMaxBottom);
    currentBandTopY = bandMaxBottom + BAND_GAP;
  }

  // Place dense leaf grids forward of their parent so every edge flows naturally left-to-right
  for (const parentKey of orderedDenseParents) {
    const leaves = denseLeafClusters.get(parentKey) || [];
    if (leaves.length === 0) continue;

    const gridCols = computeGridColumns(
      leaves.length,
      nodeWidth,
      nodeHeight,
      viewMode,
      maxBandColsUsed
    );
    const gridRows = Math.ceil(leaves.length / gridCols);
    const parentPos = finalPositions.get(parentKey)!;

    const gridStartX = parentPos.x + colStep;
    const gridTopY = currentBandTopY;
    const gutterTopY = gridTopY - 46;

    leaves.forEach((leafKey, leafIdx) => {
      const gCol = leafIdx % gridCols;
      const gRow = Math.floor(leafIdx / gridCols);
      finalPositions.set(leafKey, {
        x: gridStartX + gCol * (nodeWidth + GRID_COL_GAP),
        y: gridTopY + gRow * (nodeHeight + GRID_ROW_GAP),
      });
      leafGridRouteInfo.set(leafKey, { parentKey, gutterTopY });
      orderedNodeKeys.push(leafKey);
    });

    const gridBottom = gridTopY + (gridRows - 1) * (nodeHeight + GRID_ROW_GAP) + nodeHeight;
    currentBandTopY = gridBottom + BAND_GAP;
  }

  // Fallback for any disconnected/remaining keys
  filteredMediaMap.forEach((_, key) => {
    if (!finalPositions.has(key)) {
      finalPositions.set(key, { x: START_X, y: currentBandTopY });
      orderedNodeKeys.push(key);
    }
  });

  const nodes: Node<AnimeNodeData>[] = orderedNodeKeys.map((key) => {
    const media = filteredMediaMap.get(key)!;
    const pos = finalPositions.get(key)!;

    return {
      id: key,
      type: 'animeNode',
      position: { x: pos.x, y: pos.y },
      width: nodeWidth,
      height: nodeHeight,
      measured: {
        width: nodeWidth,
        height: nodeHeight,
      },
      data: {
        ...media,
        nodeKey: key,
        suiteMode: media.suiteMode || suiteMode,
        isNextUp: (media.suiteMode || suiteMode) === 'anime' ? Boolean(media.isNextUp) : false,
        isSearchedRoot: rootNodeKey ? key === rootNodeKey : false,
        viewMode,
      },
    };
  });

  const formattedEdges: Edge[] = reducedEdges.map((e, index) => {
    const isSequel = e.type === 'SEQUEL';
    const isPrequel = e.type === 'PREQUEL';
    const isSpinOff = e.type === 'SPIN_OFF' || e.type === 'SIDE_STORY';
    const isAlternative = e.type === 'ALTERNATIVE';

    const label = isSequel
      ? 'Sequel'
      : isPrequel
      ? 'Prequel'
      : e.type === 'SIDE_STORY'
      ? 'Side Story'
      : e.type === 'SPIN_OFF'
      ? 'Spin-off'
      : e.type === 'ALTERNATIVE'
      ? 'Alternative'
      : (e.type as RelationType).replace('_', ' ');

    const edgeStrokeWidth = isSequel || isPrequel ? 2 : isAlternative ? 1.75 : 1.25;
    const strokeColor =
      isSequel || isPrequel
        ? '#c4b5fd'
        : isSpinOff
        ? '#a7f3d0'
        : isAlternative
        ? '#fed7aa'
        : '#94a3b8';

    let routeType: EdgeRouteType = 'default';
    let archOffset: number | undefined;
    let gutterY: number | undefined;
    let gutterTopY: number | undefined;
    let channelX: number | undefined;
    let sourceHandle: string | undefined;
    let targetHandle: string | undefined;

    const srcPos = finalPositions.get(e.source);
    const tgtPos = finalPositions.get(e.target);
    const gridInfo = leafGridRouteInfo.get(e.target);

    if (gridInfo && gridInfo.parentKey === e.source && tgtPos) {
      routeType = 'grid-branch';
      gutterTopY = gridInfo.gutterTopY;
      channelX = tgtPos.x - 18;
      const parentBand = bandOfNode.get(e.source);
      if (parentBand !== undefined && parentBand < numBands - 1) {
        archOffset = START_X - 36;
        gutterY = (bandBottomY.get(parentBand) ?? (srcPos?.y ?? 0) + nodeHeight) + BAND_GAP / 2;
      }
    } else if (srcPos && tgtPos) {
      const srcBand = bandOfNode.get(e.source);
      const tgtBand = bandOfNode.get(e.target);

      if (srcBand !== undefined && tgtBand !== undefined && srcBand !== tgtBand && tgtPos.x <= srcPos.x + nodeWidth * 0.5) {
        routeType = 'band-wrap';
        const earlierBand = Math.min(srcBand, tgtBand);
        gutterY = (bandBottomY.get(earlierBand) ?? srcPos.y + nodeHeight) + BAND_GAP / 2;
      } else if (Math.abs(srcPos.x - tgtPos.x) < 10 && srcBand === tgtBand) {
        routeType = 'same-column';
        const minY = Math.min(srcPos.y, tgtPos.y);
        const maxY = Math.max(srcPos.y, tgtPos.y);
        let hasMiddleNode = false;
        for (const [midKey, midPos] of finalPositions.entries()) {
          if (midKey === e.source || midKey === e.target) continue;
          if (Math.abs(midPos.x - srcPos.x) < 10 && midPos.y > minY && midPos.y < maxY) {
            hasMiddleNode = true;
            break;
          }
        }

        if (hasMiddleNode) {
          targetHandle = 'right-target';
          archOffset = 46;
        } else if (srcPos.y < tgtPos.y) {
          sourceHandle = 'bottom-source';
          targetHandle = 'top-target';
        } else {
          sourceHandle = 'top-source';
          targetHandle = 'bottom-target';
        }
      } else if (tgtPos.x > srcPos.x + nodeWidth) {
        const clearLaneY = findCurveClearLane(
          e.source,
          e.target,
          srcPos,
          tgtPos,
          nodeWidth,
          nodeHeight,
          finalPositions
        );
        if (clearLaneY !== undefined) {
          routeType = 'curve-clear';
          gutterY = clearLaneY;
        }
      }
    }

    const edgeOpacity =
      isSequel || isPrequel
        ? 0.85
        : isAlternative
        ? routeType === 'grid-branch'
          ? 0.35
          : 0.8
        : isSpinOff
        ? routeType === 'grid-branch'
          ? 0.24
          : 0.32
        : 0.45;

    return {
      id: `e-${e.source}-${e.target}-${index}-${viewMode}-${orderMode}`,
      source: e.source,
      target: e.target,
      ...(sourceHandle ? { sourceHandle } : {}),
      ...(targetHandle ? { targetHandle } : {}),
      type: 'animeEdge',
      style: {
        strokeWidth: edgeStrokeWidth,
        strokeDasharray: isSpinOff ? '4,4' : undefined,
        stroke: strokeColor,
        opacity: edgeOpacity,
      },
      data: {
        label,
        isSequel: isSequel || isPrequel,
        isSpinOff,
        isAlternative,
        routeType,
        archOffset,
        gutterY,
        gutterTopY,
        channelX,
      },
    };
  });

  return { nodes, edges: formattedEdges };
}
