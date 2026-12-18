import { fetchAniListMediaBatch } from './anilist';
import type { AniListMedia, RelationType } from '../types/anime';

export interface RawEdge {
  source: string;
  target: string;
  type: RelationType;
}

export interface CrawlResult {
  mediaMap: Map<string, AniListMedia>;
  rawEdges: RawEdge[];
  rootId: number;
  rootNodeKey: string;
}

export function makeAniListNodeKey(id: number): string {
  return `anilist:${id}`;
}

const ALLOWED_RELATIONS: RelationType[] = [
  'SEQUEL',
  'PREQUEL',
  'SIDE_STORY',
  'SPIN_OFF',
  'ALTERNATIVE',
  'PARENT',
];

const DISALLOWED_FORMATS = ['MUSIC', 'MANGA', 'NOVEL', 'ONE_SHOT'];

const STOPWORDS = new Set([
  'the', 'and', 'part', 'season', 'movie', 'special', 'ova', 'ona',
  'series', 'first', 'second', 'final', 'act', 'chapter', 'film', 'edition', 'stage',
]);

export function createUniverseMatcher() {
  const universePhrases = new Set<string>();
  const universeTokens = new Set<string>();

  function extractTokens(mediaTitle?: { english?: string; romaji?: string; native?: string }) {
    if (!mediaTitle) return;
    const titles = [mediaTitle.english, mediaTitle.romaji, mediaTitle.native].filter(Boolean) as string[];
    for (const title of titles) {
      const base = title.split(/[:\-~]|part|season/i)[0].trim().toLowerCase();
      if (base.length >= 3) {
        universePhrases.add(base);
      }
      const clean = title.toLowerCase().replace(/[^a-z0-9\s]/g, ' ');
      const parts = clean.split(/\s+/).filter((w) => w.length >= 3 && !STOPWORDS.has(w));
      parts.forEach((p) => universeTokens.add(p));
    }
  }

  function belongsToUniverse(t?: { english?: string; romaji?: string; native?: string }): boolean {
    if ((universePhrases.size === 0 && universeTokens.size === 0) || !t) return true;
    const combined = `${t.english || ''} ${t.romaji || ''} ${t.native || ''}`.toLowerCase();
    for (const phrase of universePhrases) {
      if (combined.includes(phrase)) return true;
    }
    for (const token of universeTokens) {
      if (combined.includes(token)) return true;
    }
    return false;
  }

  return { extractTokens, belongsToUniverse };
}

export function shouldFollowAnimeRelation(options: {
  relType: RelationType;
  isRootNode: boolean;
  isSourceCrossover: boolean;
  targetTitle?: { english?: string; romaji?: string; native?: string };
  belongsToUniverse: (t?: { english?: string; romaji?: string; native?: string }) => boolean;
}): boolean {
  const { relType, isRootNode, isSourceCrossover, targetTitle, belongsToUniverse } = options;

  if (relType === 'PARENT' && !isRootNode) return false;
  if (isSourceCrossover) return false;

  if (relType === 'SEQUEL' || relType === 'PREQUEL' || relType === 'SIDE_STORY') {
    return true;
  }

  if (isRootNode) {
    return true;
  }

  return belongsToUniverse(targetTitle);
}

export type CrawlProgressCallback = (
  loaded: number,
  totalQueued: number,
  currentTitle?: string,
  mediaMap?: Map<string, AniListMedia>,
  rawEdges?: RawEdge[],
  rateLimitSeconds?: number | null
) => void;

export async function crawlTimeline(
  rootMediaId: number,
  onProgress?: CrawlProgressCallback,
  maxNodes = 60,
  signal?: AbortSignal
): Promise<CrawlResult> {
  const visited = new Set<number>();
  const queuedCanonSet = new Set<number>([rootMediaId]);
  const queuedSideSet = new Set<number>();
  const canonQueue: number[] = [rootMediaId];
  const sideQueue: number[] = [];
  const mediaMap = new Map<string, AniListMedia>();
  const rawEdges: RawEdge[] = [];
  const edgeSet = new Set<string>();

  const { extractTokens, belongsToUniverse } = createUniverseMatcher();

  function addEdge(sourceId: number, targetId: number, type: RelationType) {
    if (sourceId === targetId) return;
    const source = makeAniListNodeKey(sourceId);
    const target = makeAniListNodeKey(targetId);
    const key = `${source}->${target}`;
    if (!edgeSet.has(key)) {
      edgeSet.add(key);
      rawEdges.push({ source, target, type });
    }
  }

  function enqueueTarget(targetId: number, isCanon: boolean) {
    if (visited.has(targetId) || queuedCanonSet.has(targetId)) return;

    if (isCanon) {
      queuedCanonSet.add(targetId);
      canonQueue.push(targetId);
      return;
    }

    if (!queuedSideSet.has(targetId) && visited.size + canonQueue.length + sideQueue.length < maxNodes) {
      queuedSideSet.add(targetId);
      sideQueue.push(targetId);
    }
  }

  const BATCH_SIZE = 25;

  while ((canonQueue.length > 0 || sideQueue.length > 0) && visited.size < maxNodes) {
    if (signal?.aborted) break;

    const batchIds: number[] = [];
    while (
      (canonQueue.length > 0 || sideQueue.length > 0) &&
      batchIds.length < BATCH_SIZE &&
      visited.size + batchIds.length < maxNodes
    ) {
      const id = canonQueue.length > 0 ? canonQueue.shift()! : sideQueue.shift()!;
      if (!visited.has(id)) {
        visited.add(id);
        batchIds.push(id);
      }
    }

    if (batchIds.length === 0) break;

    try {
      const mediaList = await fetchAniListMediaBatch(batchIds, false, signal, (sec) => {
        onProgress?.(
          visited.size,
          canonQueue.length + sideQueue.length + visited.size,
          undefined,
          new Map(mediaMap),
          [...rawEdges],
          sec
        );
      });
      if (signal?.aborted) break;

      for (const media of mediaList) {
        const nodeKey = makeAniListNodeKey(media.id);
        mediaMap.set(nodeKey, { ...media, nodeKey });

        if (media.id === rootMediaId) {
          extractTokens(media.title);
        }

        const isMediaCrossover =
          media.id !== rootMediaId &&
          (/\b(vs\.?|x)\b/i.test(media.title?.english || '') ||
            /\b(vs\.?|x)\b/i.test(media.title?.romaji || ''));

        if (media.relations?.edges) {
          for (const edge of media.relations.edges) {
            const relType = edge.relationType;
            const target = edge.node;

            if (!target || !target.id) continue;
            if (!ALLOWED_RELATIONS.includes(relType)) continue;
            if (target.format && DISALLOWED_FORMATS.includes(target.format)) continue;

            if (
              !shouldFollowAnimeRelation({
                relType,
                isRootNode: media.id === rootMediaId,
                isSourceCrossover: isMediaCrossover,
                targetTitle: target.title,
                belongsToUniverse,
              })
            ) {
              continue;
            }

            let isCanonTarget = false;

            if (relType === 'SEQUEL') {
              const isMediaMovie = media.format === 'MOVIE';
              const isTargetMovie = target.format === 'MOVIE';
              if (isMediaMovie && isTargetMovie) {
                addEdge(media.id, target.id, 'SIDE_STORY');
              } else {
                addEdge(media.id, target.id, 'SEQUEL');
                extractTokens(target.title);
                isCanonTarget = true;
              }
            } else if (relType === 'PREQUEL') {
              const isMediaMovie = media.format === 'MOVIE';
              const isTargetMovie = target.format === 'MOVIE';
              if (isMediaMovie && isTargetMovie) {
                addEdge(target.id, media.id, 'SIDE_STORY');
              } else {
                // Keep semantic PREQUEL type; source is always the chronological prequel
                addEdge(target.id, media.id, 'PREQUEL');
                extractTokens(target.title);
                isCanonTarget = true;
              }
            } else if (relType === 'PARENT') {
              addEdge(target.id, media.id, 'SIDE_STORY');
            } else if (relType === 'SIDE_STORY' || relType === 'SPIN_OFF') {
              addEdge(media.id, target.id, relType);
            } else if (relType === 'ALTERNATIVE') {
              if (media.seasonYear && target.seasonYear && target.seasonYear < media.seasonYear) {
                addEdge(target.id, media.id, 'ALTERNATIVE');
              } else {
                addEdge(media.id, target.id, 'ALTERNATIVE');
              }
            }

            enqueueTarget(target.id, isCanonTarget);
          }
        }
      }

      const latestMedia = mediaList[mediaList.length - 1];
      const title = latestMedia
        ? latestMedia.title.english || latestMedia.title.romaji || 'Unknown Anime'
        : 'Loading...';

      onProgress?.(
        visited.size,
        canonQueue.length + sideQueue.length + visited.size,
        title,
        new Map(mediaMap),
        [...rawEdges],
        null
      );
    } catch (err: unknown) {
      if ((err as { name?: string })?.name === 'AbortError' || signal?.aborted) {
        break;
      }
      console.warn('Failed to fetch batch in crawler:', err);
      if (mediaMap.size === 0) {
        throw err;
      }
    }
  }

  if (mediaMap.size === 0 && !signal?.aborted) {
    throw new Error('Unable to load anime data. Please check your network or try again.');
  }

  return {
    mediaMap,
    rawEdges,
    rootId: rootMediaId,
    rootNodeKey: makeAniListNodeKey(rootMediaId),
  };
}
