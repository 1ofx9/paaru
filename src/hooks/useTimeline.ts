import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { crawlTimeline, makeAniListNodeKey } from '../api/crawler';
import type { RawEdge } from '../api/crawler';
import {
  crawlTMDBMovieCollection,
  crawlTMDBTVUniverse,
  makeTMDBMovieKey,
  makeTMDBTVKey,
} from '../api/tmdbCrawler';
import { resolveWatchOrder } from '../utils/watchOrder';
import { buildDagreLayout, filterTimelineGraph } from '../utils/layout';
import type {
  AniListMedia,
  AnimeNodeData,
  TimelineStats,
  GraphFilterOptions,
  UserMediaListEntry,
  ViewMode,
} from '../types/anime';
import type { SuiteMode } from '../types/media';
import type { Edge, Node } from '@xyflow/react';

function resolveRootNodeKey(id: number | null, mode: SuiteMode): string | null {
  if (!id) return null;
  if (mode === 'movies') return makeTMDBMovieKey(id);
  if (mode === 'shows') return makeTMDBTVKey(id);
  return makeAniListNodeKey(id);
}

export function useTimeline(
  userEntries: Map<number, UserMediaListEntry> | null,
  filters: GraphFilterOptions,
  viewMode: ViewMode = 'detailed',
  suiteMode: SuiteMode = 'anime'
) {
  const [rootMediaId, setRootMediaId] = useState<number | null>(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const idParam = urlParams.get('id');
    const parsed = idParam ? Number.parseInt(idParam, 10) : NaN;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  });

  const [isLoading, setIsLoading] = useState(false);
  const [progress, setProgress] = useState<{
    loaded: number;
    total: number;
    currentTitle: string;
    rateLimitSeconds?: number | null;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [mediaMap, setMediaMap] = useState<Map<string, AniListMedia>>(new Map());
  const [rawEdges, setRawEdges] = useState<RawEdge[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [activeTimelineMode, setActiveTimelineMode] = useState<SuiteMode>(suiteMode);
  const [rootNodeKey, setRootNodeKey] = useState<string | null>(() =>
    resolveRootNodeKey(rootMediaId, suiteMode)
  );
  const activeCrawlIdRef = useRef<number>(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setActiveTimelineMode(suiteMode);
  }, [suiteMode]);

  const loadTimeline = useCallback(async (id: number, overrideMode?: SuiteMode) => {
    const currentMode = overrideMode || suiteMode;
    setActiveTimelineMode(currentMode);
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const crawlId = ++activeCrawlIdRef.current;
    setIsLoading(true);
    setError(null);
    setProgress({ loaded: 1, total: 1, currentTitle: 'Connecting...' });
    setRootMediaId(id);
    setRootNodeKey(resolveRootNodeKey(id, currentMode));
    setSelectedNodeId(null);
    setMediaMap(new Map());
    setRawEdges([]);

    try {
      if (currentMode === 'movies') {
        const result = await crawlTMDBMovieCollection(
          id,
          (loaded, total, title) => {
            if (activeCrawlIdRef.current !== crawlId || controller.signal.aborted) return;
            setProgress({
              loaded,
              total,
              currentTitle: title ?? 'Loading movie...',
            });
          },
          controller.signal
        );
        if (activeCrawlIdRef.current !== crawlId || controller.signal.aborted) return;
        setRootNodeKey(result.rootNodeKey);
        setMediaMap(result.mediaMap);
        setRawEdges(result.rawEdges);
      } else if (currentMode === 'shows') {
        const result = await crawlTMDBTVUniverse(
          id,
          (loaded, total, title) => {
            if (activeCrawlIdRef.current !== crawlId || controller.signal.aborted) return;
            setProgress({
              loaded,
              total,
              currentTitle: title ?? 'Loading series...',
            });
          },
          controller.signal
        );
        if (activeCrawlIdRef.current !== crawlId || controller.signal.aborted) return;
        setRootNodeKey(result.rootNodeKey);
        setMediaMap(result.mediaMap);
        setRawEdges(result.rawEdges);
      } else {
        const result = await crawlTimeline(
          id,
          (loaded, total, title, _currentMediaMap, _currentRawEdges, rateLimitSeconds) => {
            if (activeCrawlIdRef.current !== crawlId || controller.signal.aborted) return;
            setProgress((prev) => ({
              loaded,
              total,
              currentTitle: title ?? prev?.currentTitle ?? 'Loading node...',
              rateLimitSeconds: rateLimitSeconds ?? null,
            }));
          },
          60,
          controller.signal
        );
        if (activeCrawlIdRef.current !== crawlId || controller.signal.aborted) return;
        setRootNodeKey(result.rootNodeKey);
        setMediaMap(result.mediaMap);
        setRawEdges(result.rawEdges);
      }
    } catch (err: unknown) {
      const errObj = err as { name?: string; message?: string };
      if (errObj?.name === 'AbortError' || controller.signal.aborted) return;
      if (activeCrawlIdRef.current === crawlId) {
        console.error('Failed to crawl timeline data:', err);
        setError(errObj?.message || 'Failed to load timeline graph');
      }
    } finally {
      if (activeCrawlIdRef.current === crawlId && !controller.signal.aborted) {
        setIsLoading(false);
        setProgress(null);
      }
    }
  }, [suiteMode]);

  const clearTimeline = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    activeCrawlIdRef.current++;
    setIsLoading(false);
    setProgress(null);
    setRootMediaId(null);
    setRootNodeKey(null);
    setMediaMap(new Map());
    setRawEdges([]);
    setSelectedNodeId(null);
    setError(null);
  }, []);

  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  useEffect(() => {
    if (rootMediaId) {
      const urlParams = new URLSearchParams(window.location.search);
      const modeParam = urlParams.get('mode') as SuiteMode | null;
      loadTimeline(rootMediaId, modeParam || suiteMode);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Filter structural nodes/edges first so Next Up is never assigned to hidden nodes
  const visibleBaseGraph = useMemo(() => {
    if (mediaMap.size === 0) {
      return { mediaMap: new Map<string, AniListMedia>(), rawEdges: [] as RawEdge[] };
    }
    return filterTimelineGraph(mediaMap, rawEdges, filters, false);
  }, [mediaMap, rawEdges, filters]);

  const watchOrderData = useMemo(() => {
    if (visibleBaseGraph.mediaMap.size === 0) {
      return {
        enhancedMediaMap: new Map<string, AnimeNodeData>(),
        nextUpIds: new Set<string>(),
        totalCompleted: 0,
        totalInTimeline: 0,
      };
    }
    return resolveWatchOrder(
      visibleBaseGraph.mediaMap,
      visibleBaseGraph.rawEdges,
      userEntries,
      activeTimelineMode,
      rootNodeKey
    );
  }, [visibleBaseGraph, userEntries, activeTimelineMode, rootNodeKey]);

  const baseLayout = useMemo(() => {
    if (watchOrderData.enhancedMediaMap.size === 0) {
      return { nodes: [] as Node<AnimeNodeData>[], edges: [] as Edge[] };
    }
    return buildDagreLayout(
      watchOrderData.enhancedMediaMap,
      visibleBaseGraph.rawEdges,
      filters,
      viewMode,
      activeTimelineMode,
      rootNodeKey
    );
  }, [watchOrderData.enhancedMediaMap, visibleBaseGraph.rawEdges, filters, viewMode, activeTimelineMode, rootNodeKey]);

  const timelineStats = useMemo<TimelineStats | null>(() => {
    if (watchOrderData.enhancedMediaMap.size === 0) return null;
    let totalEntries = 0;
    let completedEntries = 0;
    let totalEpisodes = 0;
    let watchedEpisodes = 0;
    let remainingMinutes = 0;

    watchOrderData.enhancedMediaMap.forEach((media) => {
      totalEntries++;
      const eps = media.episodes && media.episodes > 0 ? media.episodes : 1;
      totalEpisodes += eps;

      const duration = media.duration && media.duration > 0 ? media.duration : 24;

      if (media.watchStatus === 'COMPLETED') {
        completedEntries++;
        watchedEpisodes += eps;
      } else if (media.watchStatus === 'CURRENT' || media.watchStatus === 'REPEATING') {
        const prog = Math.min(media.userProgress || 0, eps);
        watchedEpisodes += prog;
        const remainingInMedia = Math.max(0, eps - prog);
        remainingMinutes += remainingInMedia * duration;
      } else {
        remainingMinutes += eps * duration;
      }
    });

    const remainingEpisodes = Math.max(0, totalEpisodes - watchedEpisodes);
    const remainingHours = Math.round((remainingMinutes / 60) * 10) / 10;
    const percentComplete = totalEpisodes > 0 ? Math.round((watchedEpisodes / totalEpisodes) * 100) : 0;

    return {
      totalEntries,
      completedEntries,
      totalEpisodes,
      watchedEpisodes,
      remainingEpisodes,
      remainingHours,
      percentComplete,
    };
  }, [watchOrderData.enhancedMediaMap]);

  const selectedMedia = useMemo(() => {
    if (!selectedNodeId) return null;
    return watchOrderData.enhancedMediaMap.get(selectedNodeId) || null;
  }, [selectedNodeId, watchOrderData.enhancedMediaMap]);

  return {
    rootMediaId,
    rootNodeKey,
    isLoading,
    progress,
    error,
    nodes: baseLayout.nodes,
    edges: baseLayout.edges,
    timelineStats,
    selectedNodeId,
    selectedMedia,
    loadTimeline,
    clearTimeline,
    setSelectedNodeId,
  };
}
