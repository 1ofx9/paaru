import { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  useReactFlow,
  PanOnScrollMode,
} from '@xyflow/react';
import type { NodeMouseHandler, Node, Edge } from '@xyflow/react';
import { AnimeNode } from './AnimeNode';
import { AnimeEdge } from './AnimeEdge';
import { CanvasControls } from './CanvasControls';
import {
  NODE_WIDTH,
  NODE_HEIGHT,
  POSTER_NODE_WIDTH,
  POSTER_NODE_HEIGHT,
} from '../utils/layout';
import type { AnimeNodeData, GraphFilterOptions, ViewMode } from '../types/anime';
import type { SuiteMode } from '../types/media';

const nodeTypes = {
  animeNode: AnimeNode,
};

const edgeTypes = {
  animeEdge: AnimeEdge,
};

const EMPTY_NODES: Node<AnimeNodeData>[] = [];
const EMPTY_EDGES: Edge[] = [];

interface TimelineCanvasProps {
  nodes: Node<AnimeNodeData>[];
  edges: Edge[];
  viewMode: ViewMode;
  orderMode: GraphFilterOptions['orderMode'];
  rootMediaId: number | null;
  onToggleViewMode: () => void;
  isLoading: boolean;
  selectedNodeId: string | null;
  targetFocusNodeId?: string | null;
  onSelectNode: (id: string | null) => void;
  onResetToEmpty: () => void;
  hasActiveAnime: boolean;
  suiteMode: SuiteMode;
  hasOpenDialog?: boolean;
}

export function TimelineCanvas({
  nodes,
  edges,
  viewMode,
  orderMode,
  rootMediaId,
  onToggleViewMode,
  isLoading,
  selectedNodeId,
  targetFocusNodeId,
  onSelectNode,
  onResetToEmpty,
  hasActiveAnime,
  suiteMode,
  hasOpenDialog = false,
}: TimelineCanvasProps) {
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const hoverRafRef = useRef<number | null>(null);
  const { fitView, setCenter } = useReactFlow();

  // Keep a snapshot of the last rendered graph while fading out so mode switches don't snap to empty
  const [exitingGraph, setExitingGraph] = useState<{
    nodes: Node<AnimeNodeData>[];
    edges: Edge[];
  } | null>(null);
  const prevGraphRef = useRef<{ nodes: Node<AnimeNodeData>[]; edges: Edge[] }>({
    nodes: [],
    edges: [],
  });

  useEffect(() => {
    if (hasActiveAnime && nodes.length > 0) {
      prevGraphRef.current = { nodes, edges };
      setExitingGraph(null);
      return;
    }

    if (!hasActiveAnime && prevGraphRef.current.nodes.length > 0) {
      setExitingGraph(prevGraphRef.current);
      const timer = setTimeout(() => {
        prevGraphRef.current = { nodes: [], edges: [] };
        setExitingGraph(null);
      }, 420);
      return () => clearTimeout(timer);
    }
  }, [hasActiveAnime, nodes, edges]);

  const activeNodes = nodes.length > 0 ? nodes : exitingGraph?.nodes ?? EMPTY_NODES;
  const activeEdges = nodes.length > 0 ? edges : exitingGraph?.edges ?? EMPTY_EDGES;

  useEffect(() => {
    return () => {
      if (hoverRafRef.current) cancelAnimationFrame(hoverRafRef.current);
    };
  }, []);

  const handleNodeMouseEnter: NodeMouseHandler = useCallback((_, node) => {
    if (hoverRafRef.current) cancelAnimationFrame(hoverRafRef.current);
    hoverRafRef.current = requestAnimationFrame(() => {
      setHoveredNodeId(node.id);
    });
  }, []);

  const handleNodeMouseLeave = useCallback(() => {
    if (hoverRafRef.current) cancelAnimationFrame(hoverRafRef.current);
    hoverRafRef.current = requestAnimationFrame(() => {
      setHoveredNodeId(null);
    });
  }, []);

  const nodeOffsetX = viewMode === 'compact' ? POSTER_NODE_WIDTH / 2 : NODE_WIDTH / 2;
  const nodeOffsetY = viewMode === 'compact' ? POSTER_NODE_HEIGHT / 2 : NODE_HEIGHT / 2;

  useEffect(() => {
    if (!targetFocusNodeId) return;
    const targetNode = nodes.find((n) => n.id === targetFocusNodeId);
    if (targetNode) {
      setCenter(targetNode.position.x + nodeOffsetX, targetNode.position.y + nodeOffsetY, {
        zoom: 1.05,
        duration: 500,
      });
    }
  }, [targetFocusNodeId, nodes, setCenter, nodeOffsetX, nodeOffsetY]);

  const lastFittedKeyRef = useRef<string | null>(null);
  const wasLoadingRef = useRef(false);

  useEffect(() => {
    const prevWasLoading = wasLoadingRef.current;
    wasLoadingRef.current = isLoading;

    if (nodes.length === 0) {
      if (!rootMediaId) {
        lastFittedKeyRef.current = null;
      }
      return;
    }

    const layoutKey = `${rootMediaId ?? 'none'}-${viewMode}-${orderMode}`;
    const shouldFitLayout = lastFittedKeyRef.current !== layoutKey;
    const shouldFitComplete = prevWasLoading && !isLoading;

    if (shouldFitLayout || shouldFitComplete) {
      lastFittedKeyRef.current = layoutKey;
      const nextNode = nodes.find((n) => n.data.isNextUp);

      const timer = setTimeout(() => {
        if (nextNode && nodes.length <= 5) {
          const isMobile = window.innerWidth < 640;
          setCenter(nextNode.position.x + nodeOffsetX, nextNode.position.y + nodeOffsetY, {
            zoom: isMobile ? 0.75 : 0.95,
            duration: shouldFitComplete ? 600 : 450,
          });
        } else {
          fitView({
            padding:
              window.innerWidth < 640
                ? { top: '165px', x: '24px', bottom: '84px' }
                : { top: '175px', x: '48px', bottom: '84px' },
            minZoom: 0.45,
            maxZoom: 1.0,
            duration: shouldFitComplete ? 500 : 400,
          });
        }
      }, 80);

      return () => clearTimeout(timer);
    }
  }, [
    nodes,
    isLoading,
    rootMediaId,
    viewMode,
    orderMode,
    fitView,
    setCenter,
    nodeOffsetX,
    nodeOffsetY,
  ]);

  const onNodeClick: NodeMouseHandler = useCallback(
    (_, node) => {
      onSelectNode(node.id);
    },
    [onSelectNode]
  );

  const handleCenterNextUp = useCallback(() => {
    const nextNode = nodes.find((n) => n.data.isNextUp);
    if (nextNode) {
      setCenter(nextNode.position.x + nodeOffsetX, nextNode.position.y + nodeOffsetY, {
        zoom: 0.95,
        duration: 500,
      });
    }
  }, [nodes, setCenter, nodeOffsetX, nodeOffsetY]);

  const hasNextUp = useMemo(() => {
    return suiteMode === 'anime' && nodes.some((n) => n.data.isNextUp);
  }, [nodes, suiteMode]);

  const activeFocusId = hoveredNodeId ?? selectedNodeId;

  const { highlightedNodeIds, highlightedEdgeIds } = useMemo(() => {
    if (!activeFocusId) {
      return { highlightedNodeIds: null, highlightedEdgeIds: null };
    }

    const nodeIds = new Set<string>([activeFocusId]);
    const edgeIds = new Set<string>();

    for (const edge of activeEdges) {
      if (edge.target === activeFocusId) {
        nodeIds.add(edge.source);
        edgeIds.add(edge.id);
      }
      if (edge.source === activeFocusId) {
        nodeIds.add(edge.target);
        edgeIds.add(edge.id);
      }
    }

    return { highlightedNodeIds: nodeIds, highlightedEdgeIds: edgeIds };
  }, [activeFocusId, activeEdges]);

  const displayNodes = useMemo(() => {
    if (!highlightedNodeIds && hoveredNodeId === null) return activeNodes;
    return activeNodes.map((node) => {
      const isDirectHover = hoveredNodeId === node.id;
      const isInPath = highlightedNodeIds ? highlightedNodeIds.has(node.id) : false;
      const isDimmed = highlightedNodeIds ? !highlightedNodeIds.has(node.id) : false;

      return {
        ...node,
        data: {
          ...node.data,
          isDirectHover,
          isInPath,
          isDimmed,
        },
      };
    });
  }, [activeNodes, highlightedNodeIds, hoveredNodeId]);

  const displayEdges = useMemo(() => {
    if (!highlightedEdgeIds) return activeEdges;
    return activeEdges.map((edge) => ({
      ...edge,
      data: {
        ...edge.data,
        isHighlighted: highlightedEdgeIds.has(edge.id),
        isDimmed: !highlightedEdgeIds.has(edge.id),
      },
    }));
  }, [activeEdges, highlightedEdgeIds]);

  return (
    <>
      <div
        className={`w-full h-full canvas-bg-dots transition-all duration-400 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          hasActiveAnime
            ? 'pointer-events-auto opacity-100 scale-100 visible'
            : 'pointer-events-none opacity-0 scale-[0.985] invisible'
        }`}
        style={{ position: 'relative', zIndex: 1 }}
      >
        <ReactFlow
          style={{ backgroundColor: 'transparent' }}
          nodes={displayNodes}
          edges={displayEdges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodeClick={onNodeClick}
          onNodeMouseEnter={handleNodeMouseEnter}
          onNodeMouseLeave={handleNodeMouseLeave}
          onPaneClick={() => {
            onSelectNode(null);
            if (hoverRafRef.current) cancelAnimationFrame(hoverRafRef.current);
            setHoveredNodeId(null);
          }}
          fitView
          fitViewOptions={{
            padding: { top: '175px', x: '48px', bottom: '84px' },
            minZoom: 0.45,
            maxZoom: 1.25,
          }}
          minZoom={0.25}
          maxZoom={2.0}
          panOnScroll={hasActiveAnime}
          panOnScrollMode={PanOnScrollMode.Free}
          zoomOnPinch={hasActiveAnime}
          zoomOnScroll={hasActiveAnime}
          panOnDrag={hasActiveAnime}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={hasActiveAnime}
          defaultEdgeOptions={{
            type: 'animeEdge',
          }}
          proOptions={{ hideAttribution: true }}
        >
          <Background
            variant={BackgroundVariant.Dots}
            gap={22}
            size={1.4}
            color="rgba(255, 255, 255, 0.20)"
          />
        </ReactFlow>
      </div>

      {hasActiveAnime && (
        <CanvasControls
          onCenterNextUp={handleCenterNextUp}
          hasNextUp={hasNextUp}
          onResetToEmpty={onResetToEmpty}
          viewMode={viewMode}
          onToggleViewMode={onToggleViewMode}
          suiteMode={suiteMode}
          hasOpenDialog={hasOpenDialog}
        />
      )}
    </>
  );
}
