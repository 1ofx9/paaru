import type { AniListMedia, AniListUser, UserMediaListEntry } from '../types/anime';
import { idbGetCached, idbSetCached, withSignal } from '../utils/db';
import { parseSearchInput } from '../utils/searchParser';

const ANILIST_GRAPHQL_ENDPOINT = 'https://graphql.anilist.co';

const CACHE_PREFIX = 'paaru_cache_';
const CACHE_TTL_MS = 1000 * 60 * 60 * 12;
const MAX_RATE_LIMIT_RETRIES = 3;
const ANILIST_BATCH_CHUNK_SIZE = 25;

const memoryCache = new Map<string, { timestamp: number; data: unknown }>();
const inFlightRequests = new Map<string, Promise<unknown>>();

function deduplicateRequest<T>(
  key: string,
  factory: () => Promise<T>,
  signal?: AbortSignal
): Promise<T> {
  let pending = inFlightRequests.get(key) as Promise<T> | undefined;
  if (!pending) {
    pending = factory().finally(() => {
      inFlightRequests.delete(key);
    });
    inFlightRequests.set(key, pending);
  }
  return withSignal(pending, signal);
}

async function getCached<T>(key: string): Promise<T | null> {
  const mem = memoryCache.get(key);
  if (mem && Date.now() - mem.timestamp < CACHE_TTL_MS) {
    return mem.data as T;
  }

  const idbData = await idbGetCached<T>(CACHE_PREFIX + key, CACHE_TTL_MS);
  if (idbData !== null) {
    memoryCache.set(key, { timestamp: Date.now(), data: idbData });
    return idbData;
  }

  return null;
}

function setCached<T>(key: string, data: T): void {
  memoryCache.set(key, { timestamp: Date.now(), data });
  void idbSetCached(CACHE_PREFIX + key, data);
}

function parseRateLimitDelay(response: Response): number {
  const reset = response.headers.get('x-ratelimit-reset');
  const retryAfter = response.headers.get('Retry-After');
  let delaySeconds = 60;

  if (reset) {
    const resetNum = Number.parseInt(reset, 10);
    if (Number.isFinite(resetNum) && resetNum > 0) {
      delaySeconds =
        resetNum > 1_000_000_000
          ? resetNum - Math.floor(Date.now() / 1000)
          : resetNum;
    }
  } else if (retryAfter) {
    const retryNum = Number.parseInt(retryAfter, 10);
    if (Number.isFinite(retryNum) && retryNum > 0) {
      delaySeconds = retryNum;
    }
  }

  return Math.min(120, Math.max(1, delaySeconds));
}

async function queryAniList<T>(
  query: string,
  variables: Record<string, unknown>,
  signal?: AbortSignal,
  onRateLimit?: (secondsRemaining: number | null) => void,
  retryCount = 0
): Promise<T> {
  const response = await fetch(ANILIST_GRAPHQL_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    },
    body: JSON.stringify({ query, variables }),
    signal,
  });

  if (response.status === 429) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    if (retryCount >= MAX_RATE_LIMIT_RETRIES) {
      throw new Error('AniList API rate limit exceeded. Please wait a moment and try again.');
    }

    const delaySeconds = parseRateLimitDelay(response);
    console.warn(`[Paaru] AniList API rate limit hit (HTTP 429). Retrying after ${delaySeconds}s...`);

    for (let s = delaySeconds; s > 0; s--) {
      onRateLimit?.(s);
      await new Promise((r) => setTimeout(r, 1000));
      if (signal?.aborted) {
        onRateLimit?.(null);
        throw new DOMException('Aborted', 'AbortError');
      }
    }
    onRateLimit?.(null);

    return queryAniList<T>(query, variables, signal, onRateLimit, retryCount + 1);
  }

  if (!response.ok) {
    let message = `AniList API Error (${response.status})`;
    try {
      const errJson = await response.json();
      if (errJson?.errors?.[0]?.message) {
        message = errJson.errors[0].message;
      }
    } catch {
      // Non-JSON error body
    }
    throw new Error(message);
  }

  const json = await response.json();
  if (json.errors && json.errors.length > 0) {
    throw new Error(json.errors[0]?.message || 'AniList API Error');
  }

  return json.data as T;
}

const MEDIA_CORE_FIELDS = `
    id
    idMal
    siteUrl
    title {
      romaji
      english
      native
      userPreferred
    }
    format
    episodes
    duration
    status
    seasonYear
    season
    startDate {
      year
      month
      day
    }
    averageScore
    genres
    coverImage {
      medium
      large
    }
    bannerImage
    description(asHtml: false)
    trailer {
      id
      site
    }
    studios(isMain: true) {
      edges {
        isMain
        node {
          name
        }
      }
    }
    relations {
      edges {
        relationType
        node {
          id
          title {
            romaji
            english
          }
          format
          seasonYear
        }
      }
    }
`;

const BATCH_MEDIA_QUERY = `
query GetBatchMedia($ids: [Int], $perPage: Int = 25) {
  Page(page: 1, perPage: $perPage) {
    media(id_in: $ids, type: ANIME) {
${MEDIA_CORE_FIELDS}
    }
  }
}
`;

const SEARCH_ANIME_QUERY = `
query SearchAnime(
  $search: String,
  $id: Int,
  $idMal: Int,
  $format_in: [MediaFormat],
  $seasonYear: Int,
  $page: Int = 1,
  $perPage: Int = 8
) {
  Page(page: $page, perPage: $perPage) {
    media(
      search: $search,
      id: $id,
      idMal: $idMal,
      format_in: $format_in,
      seasonYear: $seasonYear,
      type: ANIME,
      sort: [POPULARITY_DESC]
    ) {
      id
      title {
        romaji
        english
        native
      }
      format
      status
      episodes
      seasonYear
      coverImage {
        medium
        large
      }
      averageScore
    }
  }
}
`;

const USER_ANIME_LIST_QUERY = `
query GetUserAnimeList($userName: String) {
  User(name: $userName) {
    name
    avatar {
      medium
      large
    }
    siteUrl
  }
  MediaListCollection(userName: $userName, type: ANIME) {
    lists {
      name
      isCustomList
      status
      entries {
        mediaId
        status
        progress
        score(format: POINT_10_DECIMAL)
        updatedAt
      }
    }
  }
}
`;

const STATUS_PRIORITY: Record<UserMediaListEntry['status'], number> = {
  CURRENT: 6,
  REPEATING: 5,
  COMPLETED: 4,
  PAUSED: 3,
  PLANNING: 2,
  DROPPED: 1,
};

export async function fetchAniListMediaBatch(
  ids: number[],
  forceRefresh = false,
  signal?: AbortSignal,
  onRateLimit?: (secondsRemaining: number | null) => void
): Promise<AniListMedia[]> {
  const uniqueIds = Array.from(new Set(ids));
  if (uniqueIds.length === 0) return [];

  const results: AniListMedia[] = [];
  const missingIds: number[] = [];

  for (const id of uniqueIds) {
    const cacheKey = `media_${id}`;
    if (!forceRefresh) {
      const cached = await getCached<AniListMedia>(cacheKey);
      if (cached) {
        results.push(cached);
        continue;
      }
    }
    missingIds.push(id);
  }

  if (missingIds.length === 0) {
    return results;
  }

  for (let i = 0; i < missingIds.length; i += ANILIST_BATCH_CHUNK_SIZE) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const chunk = missingIds.slice(i, i + ANILIST_BATCH_CHUNK_SIZE);
    const dedupKey = `batch_${[...chunk].sort((a, b) => a - b).join(',')}`;

    const chunkMedia = await deduplicateRequest<AniListMedia[]>(
      dedupKey,
      async () => {
        const data = await queryAniList<{ Page: { media: AniListMedia[] } }>(
          BATCH_MEDIA_QUERY,
          { ids: chunk, perPage: chunk.length },
          undefined,
          onRateLimit
        );
        const mediaItems = data?.Page?.media || [];
        for (const media of mediaItems) {
          setCached(`media_${media.id}`, media);
        }
        return mediaItems;
      },
      signal
    );

    results.push(...chunkMedia);
  }

  return results;
}

export async function searchAnime(query: string, signal?: AbortSignal): Promise<AniListMedia[]> {
  if (!query || query.trim().length === 0) return [];

  const parsed = parseSearchInput(query);
  const cacheKey = `search_${JSON.stringify(parsed)}`;
  const cached = await getCached<AniListMedia[]>(cacheKey);
  if (cached) return cached;

  const variables: Record<string, unknown> = {};

  if (parsed.type === 'anilist_url' || parsed.type === 'numeric_id') {
    variables.id = parsed.id;
  } else if (parsed.type === 'mal_url') {
    variables.idMal = parsed.idMal;
  } else {
    if (parsed.cleanText) variables.search = parsed.cleanText;
    if (parsed.format_in && parsed.format_in.length > 0) variables.format_in = parsed.format_in;
    if (parsed.seasonYear) variables.seasonYear = parsed.seasonYear;
  }

  if (!variables.id && !variables.idMal && !variables.search && !variables.seasonYear) {
    return [];
  }

  return deduplicateRequest(
    cacheKey,
    async () => {
      const data = await queryAniList<{ Page: { media: AniListMedia[] } }>(
        SEARCH_ANIME_QUERY,
        variables
      );
      const results = data?.Page?.media || [];
      setCached(cacheKey, results);
      return results;
    },
    signal
  );
}

export async function fetchUserWatchList(
  userName: string,
  forceRefresh = false,
  signal?: AbortSignal
): Promise<{ user: AniListUser; entries: Map<number, UserMediaListEntry> }> {
  const cleanUser = userName.trim();
  const cacheKey = `user_${cleanUser.toLowerCase()}`;

  if (!forceRefresh) {
    const cached = await getCached<{ user: AniListUser; entries: [number, UserMediaListEntry][] }>(cacheKey);
    if (cached) {
      return {
        user: cached.user,
        entries: new Map(cached.entries),
      };
    }
  }

  const dedupKey = `${cacheKey}_${forceRefresh ? 'force' : 'normal'}`;
  return deduplicateRequest(
    dedupKey,
    async () => {
      const data = await queryAniList<{
        User: AniListUser;
        MediaListCollection: {
          lists: Array<{
            name: string;
            status: string;
            entries: UserMediaListEntry[];
          }>;
        };
      }>(USER_ANIME_LIST_QUERY, { userName: cleanUser });

      const entryMap = new Map<number, UserMediaListEntry>();

      if (data?.MediaListCollection?.lists) {
        for (const list of data.MediaListCollection.lists) {
          for (const entry of list.entries) {
            const existing = entryMap.get(entry.mediaId);
            if (
              !existing ||
              (STATUS_PRIORITY[entry.status] ?? 0) > (STATUS_PRIORITY[existing.status] ?? 0)
            ) {
              entryMap.set(entry.mediaId, entry);
            }
          }
        }
      }

      const user = data.User || { name: cleanUser };

      setCached(cacheKey, {
        user,
        entries: Array.from(entryMap.entries()),
      });

      return { user, entries: entryMap };
    },
    signal
  );
}
