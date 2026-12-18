import {
  fetchTMDBMovieDetails,
  fetchTMDBCollection,
  fetchTMDBTVDetails,
  searchTMDBMovies,
  searchTMDBShows,
  getTMDBImageUrl,
} from './tmdb';
import type { TMDBMovie, TMDBTVShow } from './tmdb';
import { findUniverseForTitle, matchesExpectedTitle, type UniverseQuery } from './tmdbUniverses';
import type { RawEdge } from './crawler';
import type { AniListMedia } from '../types/anime';
import { idbGetCached, idbSetCached } from '../utils/db';

export interface SuiteCrawlResult {
  mediaMap: Map<string, AniListMedia>;
  rawEdges: RawEdge[];
  rootId: number;
  rootNodeKey: string;
}

interface ShowSeasonResult {
  firstSeasonKey: string;
  lastSeasonKey: string;
  allNodeKeys: string[];
}

const RESOLVED_ID_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const MAX_HYDRATED_COLLECTION_PARTS = 12;

export function makeTMDBMovieKey(movieId: number): string {
  return `tmdb_movie:${movieId}`;
}

export function makeTMDBTVKey(showId: number, seasonNumber?: number): string {
  if (typeof seasonNumber === 'number' && seasonNumber !== 1) {
    return `tmdb_season:${showId}:${seasonNumber}`;
  }
  return `tmdb_tv:${showId}`;
}

function parseDateParts(dateStr?: string | null) {
  if (!dateStr) return undefined;
  const [y, m, d] = dateStr.split('-').map((n) => Number.parseInt(n, 10));
  if (!Number.isFinite(y)) return undefined;
  return {
    year: y,
    month: Number.isFinite(m) ? m : undefined,
    day: Number.isFinite(d) ? d : undefined,
  };
}

async function resolveCompanionId(
  cq: UniverseQuery,
  signal?: AbortSignal
): Promise<number | null> {
  if (cq.tmdbId) return cq.tmdbId;

  const cacheKey = `tmdb_resolved_${cq.type}_${cq.title.toLowerCase().trim()}_${cq.year || 'all'}`;
  const cachedId = await idbGetCached<number>(cacheKey, RESOLVED_ID_TTL_MS);
  if (cachedId) return cachedId;

  if (cq.type === 'movie') {
    const searchResults = await searchTMDBMovies(cq.title, cq.year, signal);
    const candidates = searchResults.filter((r) => matchesExpectedTitle(r.title, cq.title));
    const match =
      candidates.find((r) => r.title.toLowerCase() === cq.title.toLowerCase()) || candidates[0];
    if (!match) return null;
    await idbSetCached(cacheKey, match.id);
    return match.id;
  }

  const searchResults = await searchTMDBShows(cq.title, cq.year, signal);
  const candidates = searchResults.filter((r) => matchesExpectedTitle(r.name, cq.title));
  const match =
    candidates.find((r) => r.name.toLowerCase() === cq.title.toLowerCase()) || candidates[0];
  if (!match) return null;
  await idbSetCached(cacheKey, match.id);
  return match.id;
}

function mapShowToMediaMap(
  show: TMDBTVShow,
  mediaMap: Map<string, AniListMedia>,
  rawEdges: RawEdge[],
  onProgress?: (loaded: number, total: number, title?: string) => void
): ShowSeasonResult {
  const releaseYear = show.first_air_date ? Number.parseInt(show.first_air_date.substring(0, 4), 10) : undefined;
  const youtubeTrailer = show.videos?.results?.find((v) => v.site === 'YouTube' && v.type === 'Trailer')?.key;

  const validSeasons = (show.seasons || []).filter((s) => s.episode_count > 0);
  const regularSeasons = validSeasons
    .filter((s) => s.season_number > 0)
    .sort((a, b) => a.season_number - b.season_number);
  const specialsSeason = validSeasons.find((s) => s.season_number === 0);

  let firstSeasonKey = makeTMDBTVKey(show.id);
  let lastSeasonKey = firstSeasonKey;
  const allNodeKeys: string[] = [];

  if (regularSeasons.length > 0) {
    let prevSeasonKey: string | null = null;

    regularSeasons.forEach((season, idx) => {
      onProgress?.(idx + 1, regularSeasons.length, `${show.name}: ${season.name}`);
      const sYear = season.air_date ? Number.parseInt(season.air_date.substring(0, 4), 10) : releaseYear;
      const nodeKey = idx === 0 ? makeTMDBTVKey(show.id) : makeTMDBTVKey(show.id, season.season_number);

      if (idx === 0) firstSeasonKey = nodeKey;
      if (idx === regularSeasons.length - 1) lastSeasonKey = nodeKey;
      allNodeKeys.push(nodeKey);

      const seasonTitle =
        regularSeasons.length === 1 && season.name.toLowerCase() === 'season 1'
          ? show.name
          : `${show.name}: ${season.name}`;

      mediaMap.set(nodeKey, {
        id: show.id,
        nodeKey,
        title: {
          english: seasonTitle,
          romaji: seasonTitle,
        },
        format: 'TV',
        status: show.status === 'Ended' && idx === regularSeasons.length - 1 ? 'FINISHED' : 'RELEASING',
        episodes: season.episode_count,
        seasonYear: sYear,
        startDate: parseDateParts(season.air_date || show.first_air_date),
        averageScore: show.vote_average ? Math.round(show.vote_average * 10) : undefined,
        description: season.overview || show.overview,
        genres: show.genres?.map((g) => g.name),
        studios:
          show.networks && show.networks.length > 0
            ? {
                edges: show.networks.map((n) => ({ isMain: true, node: { id: n.id, name: n.name } })),
              }
            : undefined,
        trailer: idx === 0 && youtubeTrailer ? { id: youtubeTrailer, site: 'youtube' } : undefined,
        coverImage: {
          large: getTMDBImageUrl(season.poster_path || show.poster_path, 'w500') || undefined,
          medium: getTMDBImageUrl(season.poster_path || show.poster_path, 'w185') || undefined,
        },
        bannerImage: getTMDBImageUrl(show.backdrop_path, 'w780') || undefined,
        siteUrl: `https://www.themoviedb.org/tv/${show.id}/season/${season.season_number}`,
        relations: { edges: [] },
      });

      if (prevSeasonKey !== null) {
        rawEdges.push({
          source: prevSeasonKey,
          target: nodeKey,
          type: 'SEQUEL',
        });
      }
      prevSeasonKey = nodeKey;
    });

    if (specialsSeason) {
      const specialsKey = makeTMDBTVKey(show.id, 0);
      const specialsYear = specialsSeason.air_date
        ? Number.parseInt(specialsSeason.air_date.substring(0, 4), 10)
        : releaseYear;
      allNodeKeys.push(specialsKey);

      mediaMap.set(specialsKey, {
        id: show.id,
        nodeKey: specialsKey,
        title: {
          english: `${show.name}: Specials`,
          romaji: `${show.name}: Specials`,
        },
        format: 'SPECIAL',
        status: 'FINISHED',
        episodes: specialsSeason.episode_count,
        seasonYear: specialsYear,
        startDate: parseDateParts(specialsSeason.air_date || show.first_air_date),
        description: specialsSeason.overview || `${show.name} special episodes and extras.`,
        coverImage: {
          large: getTMDBImageUrl(specialsSeason.poster_path || show.poster_path, 'w500') || undefined,
          medium: getTMDBImageUrl(specialsSeason.poster_path || show.poster_path, 'w185') || undefined,
        },
        bannerImage: getTMDBImageUrl(show.backdrop_path, 'w780') || undefined,
        siteUrl: `https://www.themoviedb.org/tv/${show.id}/season/0`,
        relations: { edges: [] },
      });

      rawEdges.push({
        source: firstSeasonKey,
        target: specialsKey,
        type: 'SIDE_STORY',
      });
    }
  } else {
    const nodeKey = makeTMDBTVKey(show.id);
    allNodeKeys.push(nodeKey);
    mediaMap.set(nodeKey, {
      id: show.id,
      nodeKey,
      title: {
        english: show.name,
        romaji: show.name,
      },
      format: 'TV',
      status: show.status === 'Ended' ? 'FINISHED' : 'RELEASING',
      episodes: show.number_of_episodes || undefined,
      seasonYear: releaseYear,
      startDate: parseDateParts(show.first_air_date),
      averageScore: show.vote_average ? Math.round(show.vote_average * 10) : undefined,
      description: show.overview,
      genres: show.genres?.map((g) => g.name),
      studios:
        show.networks && show.networks.length > 0
          ? {
              edges: show.networks.map((n) => ({ isMain: true, node: { id: n.id, name: n.name } })),
            }
          : undefined,
      trailer: youtubeTrailer ? { id: youtubeTrailer, site: 'youtube' } : undefined,
      coverImage: {
        large: getTMDBImageUrl(show.poster_path, 'w500') || undefined,
        medium: getTMDBImageUrl(show.poster_path, 'w185') || undefined,
      },
      bannerImage: getTMDBImageUrl(show.backdrop_path, 'w780') || undefined,
      siteUrl: `https://www.themoviedb.org/tv/${show.id}`,
      relations: { edges: [] },
    });
  }

  return { firstSeasonKey, lastSeasonKey, allNodeKeys };
}

function mapMovieToMediaMap(
  movie: TMDBMovie,
  mediaMap: Map<string, AniListMedia>
): string {
  const releaseYear = movie.release_date ? Number.parseInt(movie.release_date.substring(0, 4), 10) : undefined;
  const youtubeTrailer = movie.videos?.results?.find((v) => v.site === 'YouTube' && v.type === 'Trailer')?.key;
  const nodeKey = makeTMDBMovieKey(movie.id);

  mediaMap.set(nodeKey, {
    id: movie.id,
    nodeKey,
    title: {
      english: movie.title,
      romaji: movie.title,
    },
    format: 'MOVIE',
    status: movie.status === 'Released' || !movie.status ? 'FINISHED' : 'NOT_YET_RELEASED',
    episodes: 1,
    duration: movie.runtime || undefined,
    seasonYear: releaseYear,
    startDate: parseDateParts(movie.release_date),
    averageScore: movie.vote_average ? Math.round(movie.vote_average * 10) : undefined,
    description: movie.overview,
    genres: movie.genres?.map((g) => g.name),
    studios:
      movie.production_companies && movie.production_companies.length > 0
        ? {
            edges: movie.production_companies.map((c, idx) => ({
              isMain: idx === 0,
              node: { id: c.id, name: c.name },
            })),
          }
        : undefined,
    trailer: youtubeTrailer ? { id: youtubeTrailer, site: 'youtube' } : undefined,
    coverImage: {
      large: getTMDBImageUrl(movie.poster_path, 'w500') || undefined,
      medium: getTMDBImageUrl(movie.poster_path, 'w185') || undefined,
    },
    bannerImage: getTMDBImageUrl(movie.backdrop_path, 'w780') || undefined,
    siteUrl: `https://www.themoviedb.org/movie/${movie.id}`,
    relations: { edges: [] },
  });

  return nodeKey;
}

export async function crawlTMDBMovieCollection(
  rootMovieId: number,
  onProgress?: (loaded: number, total: number, title?: string) => void,
  signal?: AbortSignal
): Promise<SuiteCrawlResult> {
  onProgress?.(1, 3, 'Fetching movie details...');
  const rootMovie = await fetchTMDBMovieDetails(rootMovieId, signal);
  const rootNodeKey = makeTMDBMovieKey(rootMovie.id);

  const mediaMap = new Map<string, AniListMedia>();
  const rawEdges: RawEdge[] = [];
  const processedMovieKeys = new Set<string>();

  const collectionId = rootMovie.belongs_to_collection?.id;
  let lastCollectionMovieKey = rootNodeKey;

  if (collectionId) {
    onProgress?.(1, 3, `Loading collection: ${rootMovie.belongs_to_collection?.name}...`);
    try {
      const collection = await fetchTMDBCollection(collectionId, signal);
      const sortedParts = [...collection.parts].sort((a, b) => {
        const dateA = a.release_date || '9999-99-99';
        const dateB = b.release_date || '9999-99-99';
        return dateA.localeCompare(dateB);
      });

      const hydratedMovies = new Map<number, TMDBMovie>([[rootMovie.id, rootMovie]]);
      const partsToHydrate = sortedParts
        .filter((p) => p.id !== rootMovie.id)
        .slice(0, MAX_HYDRATED_COLLECTION_PARTS);

      if (partsToHydrate.length > 0) {
        const details = await Promise.allSettled(
          partsToHydrate.map((p) => fetchTMDBMovieDetails(p.id, signal))
        );
        for (const res of details) {
          if (res.status === 'fulfilled') {
            hydratedMovies.set(res.value.id, res.value);
          }
        }
      }

      let prevKey: string | null = null;
      let idx = 0;

      for (const part of sortedParts) {
        idx++;
        onProgress?.(idx, sortedParts.length, part.title);
        const partKey = makeTMDBMovieKey(part.id);
        processedMovieKeys.add(partKey);
        lastCollectionMovieKey = partKey;

        const fullMovie = hydratedMovies.get(part.id);
        if (fullMovie) {
          mapMovieToMediaMap(fullMovie, mediaMap);
        } else {
          const releaseYear = part.release_date ? Number.parseInt(part.release_date.substring(0, 4), 10) : undefined;
          mediaMap.set(partKey, {
            id: part.id,
            nodeKey: partKey,
            title: { english: part.title, romaji: part.title },
            format: 'MOVIE',
            status: 'FINISHED',
            episodes: 1,
            seasonYear: releaseYear,
            startDate: parseDateParts(part.release_date),
            averageScore: part.vote_average ? Math.round(part.vote_average * 10) : undefined,
            description: part.overview,
            genres: rootMovie.genres?.map((g) => g.name),
            coverImage: {
              large: getTMDBImageUrl(part.poster_path, 'w500') || undefined,
              medium: getTMDBImageUrl(part.poster_path, 'w185') || undefined,
            },
            bannerImage: getTMDBImageUrl(part.backdrop_path, 'w780') || undefined,
            siteUrl: `https://www.themoviedb.org/movie/${part.id}`,
            relations: { edges: [] },
          });
        }

        if (prevKey !== null) {
          rawEdges.push({
            source: prevKey,
            target: partKey,
            type: 'SEQUEL',
          });
        }
        prevKey = partKey;
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') throw err;
      mapMovieToMediaMap(rootMovie, mediaMap);
      processedMovieKeys.add(rootNodeKey);
    }
  } else {
    mapMovieToMediaMap(rootMovie, mediaMap);
    processedMovieKeys.add(rootNodeKey);
  }

  const universe = findUniverseForTitle(rootMovie.title);
  if (universe) {
    onProgress?.(2, 3, `Expanding ${universe.name}...`);
    const companionQueries = universe.queries.filter(
      (q) => !matchesExpectedTitle(rootMovie.title, q.title)
    );

    const companionResults = await Promise.allSettled(
      companionQueries.map(async (cq) => {
        try {
          const resolvedId = await resolveCompanionId(cq, signal);
          if (!resolvedId) return null;

          if (cq.type === 'movie') {
            if (processedMovieKeys.has(makeTMDBMovieKey(resolvedId))) return null;
            const movieData = await fetchTMDBMovieDetails(resolvedId, signal);
            return { cq, movieData, showData: null };
          } else {
            const showData = await fetchTMDBTVDetails(resolvedId, signal);
            return { cq, showData, movieData: null };
          }
        } catch {
          return null;
        }
      })
    );

    for (const res of companionResults) {
      if (res.status !== 'fulfilled' || !res.value) continue;
      const { cq, movieData, showData } = res.value;

      const resolveAnchorKey = (fallbackKey: string): string => {
        if (cq.anchorTitle) {
          for (const mKey of processedMovieKeys) {
            const media = mediaMap.get(mKey);
            if (media && matchesExpectedTitle(media.title.english, cq.anchorTitle)) {
              return mKey;
            }
          }
        }
        return fallbackKey;
      };

      if (cq.type === 'movie' && movieData) {
        const movieKey = mapMovieToMediaMap(movieData, mediaMap);
        processedMovieKeys.add(movieKey);
        const targetKey = resolveAnchorKey(rootNodeKey);

        if (cq.relation === 'PREQUEL') {
          rawEdges.push({ source: movieKey, target: targetKey, type: 'PREQUEL' });
        } else if (cq.relation === 'SEQUEL') {
          rawEdges.push({ source: targetKey, target: movieKey, type: 'SEQUEL' });
        } else {
          rawEdges.push({ source: targetKey, target: movieKey, type: cq.relation });
        }
      } else if (cq.type === 'tv' && showData) {
        const { firstSeasonKey, lastSeasonKey } = mapShowToMediaMap(showData, mediaMap, rawEdges);
        const targetKey = resolveAnchorKey(lastCollectionMovieKey || rootNodeKey);

        if (cq.relation === 'PREQUEL') {
          rawEdges.push({ source: lastSeasonKey, target: targetKey, type: 'PREQUEL' });
        } else {
          rawEdges.push({ source: targetKey, target: firstSeasonKey, type: cq.relation });
        }
      }
    }
  }

  return {
    mediaMap,
    rawEdges,
    rootId: rootMovieId,
    rootNodeKey,
  };
}

export async function crawlTMDBTVUniverse(
  rootTvId: number,
  onProgress?: (loaded: number, total: number, title?: string) => void,
  signal?: AbortSignal
): Promise<SuiteCrawlResult> {
  onProgress?.(1, 3, 'Fetching series details...');
  const rootShow = await fetchTMDBTVDetails(rootTvId, signal);
  const rootNodeKey = makeTMDBTVKey(rootShow.id);

  const mediaMap = new Map<string, AniListMedia>();
  const rawEdges: RawEdge[] = [];

  const rootShowInfo = mapShowToMediaMap(rootShow, mediaMap, rawEdges, onProgress);
  const showInfoMap = new Map<string, ShowSeasonResult>();
  showInfoMap.set(rootShowInfo.firstSeasonKey, rootShowInfo);

  const universe = findUniverseForTitle(rootShow.name);

  if (universe) {
    onProgress?.(2, 3, `Expanding ${universe.name}...`);
    const companionQueries = universe.queries.filter(
      (q) => !matchesExpectedTitle(rootShow.name, q.title)
    );

    const settled = await Promise.allSettled(
      companionQueries.map(async (cq) => {
        try {
          const resolvedId = await resolveCompanionId(cq, signal);
          if (!resolvedId) return null;

          if (cq.type === 'tv') {
            if (resolvedId === rootTvId) return null;
            const showData = await fetchTMDBTVDetails(resolvedId, signal);
            return { cq, showData, movieData: null };
          } else {
            const movieData = await fetchTMDBMovieDetails(resolvedId, signal);
            return { cq, showData: null, movieData };
          }
        } catch {
          return null;
        }
      })
    );

    for (const res of settled) {
      if (res.status !== 'fulfilled' || !res.value) continue;
      const { cq, showData, movieData } = res.value;

      let targetShowInfo = rootShowInfo;
      if (cq.anchorTitle) {
        for (const [sKey, sInfo] of showInfoMap.entries()) {
          const media = mediaMap.get(sKey);
          if (media && matchesExpectedTitle(media.title.english, cq.anchorTitle)) {
            targetShowInfo = sInfo;
            break;
          }
        }
      }

      if (cq.type === 'tv' && showData) {
        const companionInfo = mapShowToMediaMap(showData, mediaMap, rawEdges);
        showInfoMap.set(companionInfo.firstSeasonKey, companionInfo);

        if (cq.relation === 'SEQUEL') {
          rawEdges.push({
            source: targetShowInfo.lastSeasonKey,
            target: companionInfo.firstSeasonKey,
            type: 'SEQUEL',
          });
        } else if (cq.relation === 'PREQUEL') {
          rawEdges.push({
            source: companionInfo.lastSeasonKey,
            target: targetShowInfo.firstSeasonKey,
            type: 'PREQUEL',
          });
        } else {
          rawEdges.push({
            source: targetShowInfo.firstSeasonKey,
            target: companionInfo.firstSeasonKey,
            type: cq.relation,
          });
        }
      } else if (cq.type === 'movie' && movieData) {
        const movieKey = mapMovieToMediaMap(movieData, mediaMap);

        if (cq.relation === 'SEQUEL') {
          rawEdges.push({
            source: targetShowInfo.lastSeasonKey,
            target: movieKey,
            type: 'SEQUEL',
          });
        } else if (cq.relation === 'PREQUEL') {
          rawEdges.push({
            source: movieKey,
            target: targetShowInfo.firstSeasonKey,
            type: 'PREQUEL',
          });
        } else {
          rawEdges.push({
            source: targetShowInfo.firstSeasonKey,
            target: movieKey,
            type: cq.relation,
          });
        }
      }
    }
  }

  onProgress?.(3, 3, 'Complete');

  return {
    mediaMap,
    rawEdges,
    rootId: rootTvId,
    rootNodeKey,
  };
}
