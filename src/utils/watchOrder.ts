import type { AniListMedia, AnimeNodeData, UserMediaListEntry, WatchStatus } from '../types/anime';
import type { RawEdge } from '../api/crawler';
import type { SuiteMode } from '../types/media';

export interface WatchOrderResolution {
  enhancedMediaMap: Map<string, AnimeNodeData>;
  nextUpIds: Set<string>;
  totalCompleted: number;
  totalInTimeline: number;
}

function isCanonRelation(type: string): boolean {
  return type === 'SEQUEL' || type === 'PREQUEL';
}

export function resolveWatchOrder(
  mediaMap: Map<string, AniListMedia>,
  rawEdges: RawEdge[],
  userEntries: Map<number, UserMediaListEntry> | null,
  suiteMode: SuiteMode = 'anime',
  rootNodeKey?: string | null
): WatchOrderResolution {
  const enhancedMap = new Map<string, AnimeNodeData>();

  let totalCompleted = 0;
  const totalInTimeline = mediaMap.size;

  const prereqMap = new Map<string, Array<{ source: string; type: string }>>();
  const outgoingMap = new Map<string, Array<{ target: string; type: string }>>();

  for (const edge of rawEdges) {
    if (!mediaMap.has(edge.source) || !mediaMap.has(edge.target)) continue;

    if (!prereqMap.has(edge.target)) {
      prereqMap.set(edge.target, []);
    }
    prereqMap.get(edge.target)!.push({ source: edge.source, type: edge.type });

    if (!outgoingMap.has(edge.source)) {
      outgoingMap.set(edge.source, []);
    }
    outgoingMap.get(edge.source)!.push({ target: edge.target, type: edge.type });
  }

  mediaMap.forEach((media, key) => {
    let watchStatus: WatchStatus = 'UNWATCHED';
    let userProgress: number | undefined;
    let userScore: number | undefined;

    if (suiteMode === 'anime' && userEntries && userEntries.has(media.id)) {
      const entry = userEntries.get(media.id)!;
      watchStatus = entry.status as WatchStatus;
      userProgress = entry.progress;
      userScore = entry.score;
    }

    if (watchStatus === 'COMPLETED') {
      totalCompleted++;
    }

    enhancedMap.set(key, {
      ...media,
      nodeKey: key,
      suiteMode,
      watchStatus,
      userProgress,
      userScore,
      isNextUp: false,
    });
  });

  const nextUpIds = new Set<string>();

  if (suiteMode !== 'anime' || !userEntries) {
    return {
      enhancedMediaMap: enhancedMap,
      nextUpIds,
      totalCompleted,
      totalInTimeline,
    };
  }

  if (totalCompleted === 0) {
    let startingKey: string | null = null;

    if (rootNodeKey && mediaMap.has(rootNodeKey)) {
      let curr = rootNodeKey;
      const visitedBack = new Set<string>([curr]);
      while (true) {
        const currMedia = mediaMap.get(curr);
        const currYear = currMedia?.seasonYear || currMedia?.startDate?.year || 9999;
        const inCanon = (prereqMap.get(curr) || []).filter(
          (p) => isCanonRelation(p.type) && !visitedBack.has(p.source)
        );
        const earlierPred = inCanon.find((p) => {
          if (p.type === 'PREQUEL') return true;
          const pMedia = mediaMap.get(p.source);
          const pYear = pMedia?.seasonYear || pMedia?.startDate?.year || 9999;
          return pYear <= currYear && (pMedia?.format === 'TV' || pMedia?.format === 'MOVIE');
        });
        if (earlierPred) {
          visitedBack.add(earlierPred.source);
          curr = earlierPred.source;
        } else {
          break;
        }
      }
      startingKey = curr;
    }

    if (!startingKey) {
      const incomingCanonCounts = new Map<string, number>();
      mediaMap.forEach((_, key) => incomingCanonCounts.set(key, 0));

      rawEdges.forEach((edge) => {
        if (isCanonRelation(edge.type) && mediaMap.has(edge.source) && mediaMap.has(edge.target)) {
          incomingCanonCounts.set(edge.target, (incomingCanonCounts.get(edge.target) || 0) + 1);
        }
      });

      const candidates = Array.from(mediaMap.entries())
        .filter(([key]) => (incomingCanonCounts.get(key) || 0) === 0)
        .map(([key, media]) => ({ key, media }));

      const tvCandidates = candidates.filter((c) => c.media.format === 'TV');
      const movieCandidates = candidates.filter((c) => c.media.format === 'MOVIE');
      const eligible =
        tvCandidates.length > 0
          ? tvCandidates
          : movieCandidates.length > 0
          ? movieCandidates
          : candidates;

      eligible.sort((a, b) => {
        const yA = a.media.seasonYear || a.media.startDate?.year || 9999;
        const yB = b.media.seasonYear || b.media.startDate?.year || 9999;
        return yA - yB;
      });

      if (eligible.length > 0) {
        startingKey = eligible[0].key;
      }
    }

    if (startingKey !== null) {
      nextUpIds.add(startingKey);
      const node = enhancedMap.get(startingKey);
      if (node && node.watchStatus !== 'CURRENT' && node.watchStatus !== 'REPEATING') {
        node.isNextUp = true;
      }
    }
  } else {
    const canonNextUp = new Set<string>();
    const sideNextUp = new Set<string>();

    mediaMap.forEach((_, key) => {
      const node = enhancedMap.get(key);
      if (node?.watchStatus === 'COMPLETED') {
        const outgoing = outgoingMap.get(key) || [];
        for (const out of outgoing) {
          const downstreamNode = enhancedMap.get(out.target);
          if (
            downstreamNode &&
            downstreamNode.watchStatus !== 'COMPLETED' &&
            downstreamNode.watchStatus !== 'CURRENT' &&
            downstreamNode.watchStatus !== 'REPEATING'
          ) {
            const prereqs = prereqMap.get(out.target) || [];
            const canonPrereqs = prereqs.filter((p) => isCanonRelation(p.type));
            const allCanonWatched = canonPrereqs.every(
              (p) => enhancedMap.get(p.source)?.watchStatus === 'COMPLETED'
            );

            if (allCanonWatched) {
              if (isCanonRelation(out.type)) {
                canonNextUp.add(out.target);
              } else {
                sideNextUp.add(out.target);
              }
            }
          }
        }
      }
    });

    const chosen = canonNextUp.size > 0 ? canonNextUp : sideNextUp;
    chosen.forEach((key) => {
      nextUpIds.add(key);
      const node = enhancedMap.get(key);
      if (node) {
        node.isNextUp = true;
      }
    });
  }

  return {
    enhancedMediaMap: enhancedMap,
    nextUpIds,
    totalCompleted,
    totalInTimeline,
  };
}
