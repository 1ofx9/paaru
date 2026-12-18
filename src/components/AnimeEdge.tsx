import { memo } from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  type EdgeProps,
} from '@xyflow/react';

export type EdgeRouteType = 'default' | 'same-column' | 'curve-clear' | 'band-wrap' | 'grid-branch';

export interface AnimeEdgeData {
  label?: string;
  isSequel?: boolean;
  isSpinOff?: boolean;
  isAlternative?: boolean;
  routeType?: EdgeRouteType;
  archOffset?: number;
  gutterY?: number;
  gutterTopY?: number;
  channelX?: number;
  isHighlighted?: boolean;
  isDimmed?: boolean;
}

interface Point {
  x: number;
  y: number;
}

function buildRoundedPolyline(points: Point[], radius = 14): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  const parts: string[] = [`M ${points[0].x} ${points[0].y}`];

  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const next = points[i + 1];

    const dx1 = curr.x - prev.x;
    const dy1 = curr.y - prev.y;
    const dx2 = next.x - curr.x;
    const dy2 = next.y - curr.y;
    const len1 = Math.hypot(dx1, dy1);
    const len2 = Math.hypot(dx2, dy2);

    if (len1 < 0.5 || len2 < 0.5) {
      parts.push(`L ${curr.x} ${curr.y}`);
      continue;
    }

    const r = Math.min(radius, len1 / 2, len2 / 2);
    const inX = curr.x - (dx1 / len1) * r;
    const inY = curr.y - (dy1 / len1) * r;
    const outX = curr.x + (dx2 / len2) * r;
    const outY = curr.y + (dy2 / len2) * r;

    parts.push(`L ${inX} ${inY} Q ${curr.x} ${curr.y} ${outX} ${outY}`);
  }

  const last = points[points.length - 1];
  parts.push(`L ${last.x} ${last.y}`);
  return parts.join(' ');
}

function computeEdgeGeometry(
  sourceX: number,
  sourceY: number,
  targetX: number,
  targetY: number,
  sourcePosition: EdgeProps['sourcePosition'],
  targetPosition: EdgeProps['targetPosition'],
  edgeData?: AnimeEdgeData
): { path: string; labelX: number; labelY: number } {
  if (edgeData?.routeType === 'band-wrap' && typeof edgeData.gutterY === 'number') {
    const exitX = sourceX + 22;
    const enterX = targetX - 24;
    const gutterY = edgeData.gutterY;
    const path = buildRoundedPolyline(
      [
        { x: sourceX, y: sourceY },
        { x: exitX, y: sourceY },
        { x: exitX, y: gutterY },
        { x: enterX, y: gutterY },
        { x: enterX, y: targetY },
        { x: targetX, y: targetY },
      ],
      14
    );
    return {
      path,
      labelX: (exitX + enterX) / 2,
      labelY: gutterY,
    };
  }

  if (
    edgeData?.routeType === 'grid-branch' &&
    typeof edgeData.gutterTopY === 'number' &&
    typeof edgeData.channelX === 'number'
  ) {
    const outerChannelX = edgeData.archOffset;
    if (typeof outerChannelX === 'number') {
      const exitX = sourceX + 18;
      const gutterTopY = edgeData.gutterTopY;
      const channelX = edgeData.channelX;
      const escapeY = edgeData.gutterY ?? sourceY + 46;
      const path = buildRoundedPolyline(
        [
          { x: sourceX, y: sourceY },
          { x: exitX, y: sourceY },
          { x: exitX, y: escapeY },
          { x: outerChannelX, y: escapeY },
          { x: outerChannelX, y: gutterTopY },
          { x: channelX, y: gutterTopY },
          { x: channelX, y: targetY },
          { x: targetX, y: targetY },
        ],
        12
      );
      return {
        path,
        labelX: (exitX + channelX) / 2,
        labelY: gutterTopY,
      };
    }

    const dx = Math.max(48, Math.abs(targetX - sourceX));
    const cp1X = sourceX + dx * 0.35;
    const cp2X = targetX - Math.min(80, dx * 0.45);
    const path = `M ${sourceX} ${sourceY} C ${cp1X} ${sourceY}, ${cp2X} ${targetY}, ${targetX} ${targetY}`;
    const labelX = 0.125 * sourceX + 0.375 * cp1X + 0.375 * cp2X + 0.125 * targetX;
    const labelY = 0.5 * (sourceY + targetY);
    return { path, labelX, labelY };
  }

  if (edgeData?.routeType === 'same-column') {
    if (typeof edgeData.archOffset === 'number') {
      const sideX = Math.max(sourceX, targetX) + edgeData.archOffset;
      const path = `M ${sourceX} ${sourceY} C ${sideX} ${sourceY}, ${sideX} ${targetY}, ${targetX} ${targetY}`;
      return {
        path,
        labelX: 0.125 * sourceX + 0.75 * sideX + 0.125 * targetX,
        labelY: (sourceY + targetY) / 2,
      };
    }

    const [verticalPath, labelX, labelY] = getBezierPath({
      sourceX,
      sourceY,
      sourcePosition,
      targetX,
      targetY,
      targetPosition,
      curvature: 0.25,
    });
    return { path: verticalPath, labelX, labelY };
  }

  if (edgeData?.routeType === 'curve-clear' && typeof edgeData.gutterY === 'number') {
    const dx = targetX - sourceX;
    const avgY = (sourceY + targetY) / 2;
    const ctrlY = avgY + (edgeData.gutterY - avgY) / 0.75;
    const cp1X = sourceX + dx * 0.25;
    const cp2X = targetX - dx * 0.25;
    const path = `M ${sourceX} ${sourceY} C ${cp1X} ${ctrlY}, ${cp2X} ${ctrlY}, ${targetX} ${targetY}`;
    return {
      path,
      labelX: (sourceX + targetX) / 2,
      labelY: edgeData.gutterY,
    };
  }

  const [bezierPath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    curvature: 0.35,
  });

  return { path: bezierPath, labelX, labelY };
}

export const AnimeEdge = memo(({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style,
  data,
  markerEnd,
}: EdgeProps) => {
  const edgeData = data as AnimeEdgeData | undefined;

  const { path: edgePath, labelX, labelY } = computeEdgeGeometry(
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    edgeData
  );

  const labelText = edgeData?.label;
  const isSequel = edgeData?.isSequel;
  const isSpinOff = edgeData?.isSpinOff;
  const isAlternative = edgeData?.isAlternative;

  const isHighlighted = edgeData?.isHighlighted;
  const isDimmed = edgeData?.isDimmed;

  const showLabel = Boolean(
    labelText &&
      (isHighlighted || ((isSequel || isAlternative) && edgeData?.routeType !== 'grid-branch'))
  );

  const edgeStyle = {
    ...style,
    opacity: isDimmed ? 0.15 : isHighlighted ? 1 : style?.opacity,
    strokeWidth: isHighlighted ? ((style?.strokeWidth as number) || 2) + 1.25 : style?.strokeWidth,
    filter: isHighlighted
      ? isSequel
        ? 'drop-shadow(0 0 5px rgba(196,181,253,0.75))'
        : isSpinOff
        ? 'drop-shadow(0 0 5px rgba(167,243,208,0.75))'
        : 'drop-shadow(0 0 5px rgba(254,215,170,0.75))'
      : undefined,
    pointerEvents: 'none' as const,
    transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
  };

  const showVerticalDots =
    edgeData?.routeType === 'same-column' && typeof edgeData?.archOffset !== 'number';

  return (
    <>
      <BaseEdge id={id} path={edgePath} style={edgeStyle} markerEnd={markerEnd} interactionWidth={0} />
      {showVerticalDots && (
        <>
          <circle cx={sourceX} cy={sourceY} r={3} fill="#52525b" className="pointer-events-none" />
          <circle cx={targetX} cy={targetY} r={3} fill="#52525b" className="pointer-events-none" />
        </>
      )}
      {showLabel && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              pointerEvents: 'none',
              opacity: isDimmed ? 0.3 : 1,
              transition: 'opacity 0.2s ease',
            }}
            className="nodrag nopan z-10"
          >
            <div
              className="px-2.5 py-0.5 rounded-full text-[9.5px] font-sans font-medium tracking-normal border select-none transition-all whitespace-nowrap backdrop-blur-md bg-[#09090b]/90 text-zinc-300 border-white/10 shadow-[0_4px_12px_rgba(0,0,0,0.5)]"
              style={{
                borderColor: isSequel
                  ? '#7c3aed60'
                  : isSpinOff
                  ? '#05966960'
                  : isAlternative
                  ? '#ea580c60'
                  : undefined,
              }}
            >
              {labelText}
            </div>
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
});

AnimeEdge.displayName = 'AnimeEdge';
