import { useState, useEffect, useMemo, useRef } from 'react';
import type { Node as FlowNode } from '@xyflow/react';
import { searchAnime } from '../api/anilist';
import {
  searchTMDBMovies,
  searchTMDBShows,
  fetchTMDBMovieDetails,
  fetchTMDBTVDetails,
  getTMDBImageUrl,
  hasTMDBKey,
} from '../api/tmdb';
import type { AniListMedia, AnimeNodeData } from '../types/anime';
import type { SuiteMode } from '../types/media';
import { parseSearchInput } from '../utils/searchParser';

type SelectableSearchItem =
  | { type: 'graph'; id: string; numericId: number; node: FlowNode<AnimeNodeData> }
  | { type: 'media'; id: number; media: AniListMedia };

interface UseMediaSearchOptions {
  suiteMode: SuiteMode;
  activeTMDBKey: string;
  nodes?: FlowNode<AnimeNodeData>[];
  onSelectTimeline: (id: number, mode?: SuiteMode) => void;
  onSelectSuiteMode: (mode: SuiteMode) => void;
}

export function useMediaSearch({
  suiteMode,
  activeTMDBKey,
  nodes,
  onSelectTimeline,
  onSelectSuiteMode,
}: UseMediaSearchOptions) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<AniListMedia[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const isPastedRef = useRef(false);
  const searchCacheRef = useRef<Map<string, AniListMedia[]>>(new Map());

  useEffect(() => {
    setSearchResults([]);
    setSearchQuery('');
    setSearchError(null);
    setSelectedIndex(0);
  }, [suiteMode]);

  const parsedQuery = useMemo(() => parseSearchInput(searchQuery), [searchQuery]);

  const inGraphMatches = useMemo(() => {
    if (!nodes || nodes.length === 0 || !searchQuery.trim()) return [];
    const q = searchQuery.trim().toLowerCase();
    if (q.startsWith('http') || q.includes('.co') || q.includes('.net') || q.includes('.org')) return [];

    return nodes
      .filter((node) => {
        const eng = (node.data.title.english || '').toLowerCase();
        const rom = (node.data.title.romaji || '').toLowerCase();
        const nat = (node.data.title.native || '').toLowerCase();
        return eng.includes(q) || rom.includes(q) || nat.includes(q);
      })
      .slice(0, 4);
  }, [nodes, searchQuery]);

  const selectableItems = useMemo<SelectableSearchItem[]>(() => {
    const items: SelectableSearchItem[] = [];

    for (const node of inGraphMatches) {
      items.push({ type: 'graph', id: node.id, numericId: node.data.id, node });
    }

    for (const media of searchResults) {
      if (!inGraphMatches.some((n) => n.data.id === media.id)) {
        items.push({ type: 'media', id: media.id, media });
      }
    }

    return items;
  }, [inGraphMatches, searchResults]);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      setIsSearching(false);
      setSearchError(null);
      setSelectedIndex(0);
      return;
    }

    const parsed = parsedQuery;
    const isDirect =
      parsed.type === 'anilist_url' ||
      parsed.type === 'numeric_id' ||
      parsed.type === 'mal_url' ||
      parsed.type === 'tmdb_movie_url' ||
      parsed.type === 'tmdb_tv_url';

    const cacheKey = `${suiteMode}_${JSON.stringify(parsed)}`;
    if (searchCacheRef.current.has(cacheKey)) {
      setSearchResults(searchCacheRef.current.get(cacheKey)!);
      setIsSearching(false);
      setSearchError(null);
      return;
    }

    if (!isDirect && parsed.cleanText.length < 2 && !parsed.format_in && !parsed.seasonYear) {
      setIsSearching(false);
      setSearchError(null);
      return;
    }

    setIsSearching(true);
    setSearchError(null);
    const controller = new AbortController();
    const delay = isPastedRef.current || isDirect ? 0 : 220;
    isPastedRef.current = false;

    const timeout = setTimeout(async () => {
      try {
        if (parsed.type === 'anilist_url' && parsed.id) {
          if (suiteMode !== 'anime') onSelectSuiteMode('anime');
          onSelectTimeline(parsed.id, 'anime');
          setSearchQuery('');
          setIsSearching(false);
          return;
        }
        if (parsed.type === 'tmdb_movie_url' && parsed.id) {
          if (suiteMode !== 'movies') onSelectSuiteMode('movies');
          onSelectTimeline(parsed.id, 'movies');
          setSearchQuery('');
          setIsSearching(false);
          return;
        }
        if (parsed.type === 'tmdb_tv_url' && parsed.id) {
          if (suiteMode !== 'shows') onSelectSuiteMode('shows');
          onSelectTimeline(parsed.id, 'shows');
          setSearchQuery('');
          setIsSearching(false);
          return;
        }

        const queryText = parsed.cleanText || trimmed;
        const searchYear = parsed.seasonYear;

        if (suiteMode === 'movies') {
          if (!hasTMDBKey()) {
            setIsSearching(false);
            setSearchResults([]);
            return;
          }
          const tmdbMovies =
            parsed.type === 'numeric_id' && parsed.id
              ? [await fetchTMDBMovieDetails(parsed.id, controller.signal)]
              : await searchTMDBMovies(queryText, searchYear, controller.signal);
          const mapped: AniListMedia[] = tmdbMovies.map((m) => {
            const releaseYear = m.release_date ? Number.parseInt(m.release_date.substring(0, 4), 10) : undefined;
            return {
              id: m.id,
              title: { english: m.title, romaji: m.title },
              format: 'MOVIE',
              seasonYear: releaseYear,
              startDate: releaseYear ? { year: releaseYear } : undefined,
              averageScore: m.vote_average ? Math.round(m.vote_average * 10) : undefined,
              description: m.overview,
              coverImage: {
                large: getTMDBImageUrl(m.poster_path, 'w500') || undefined,
                medium: getTMDBImageUrl(m.poster_path, 'w185') || undefined,
              },
              bannerImage: getTMDBImageUrl(m.backdrop_path, 'w780') || undefined,
              siteUrl: `https://www.themoviedb.org/movie/${m.id}`,
            };
          });
          searchCacheRef.current.set(cacheKey, mapped);
          setSearchResults(mapped);
          setSelectedIndex(0);
        } else if (suiteMode === 'shows') {
          if (!hasTMDBKey()) {
            setIsSearching(false);
            setSearchResults([]);
            return;
          }
          const tmdbShows =
            parsed.type === 'numeric_id' && parsed.id
              ? [await fetchTMDBTVDetails(parsed.id, controller.signal)]
              : await searchTMDBShows(queryText, searchYear, controller.signal);
          const mapped: AniListMedia[] = tmdbShows.map((s) => {
            const releaseYear = s.first_air_date ? Number.parseInt(s.first_air_date.substring(0, 4), 10) : undefined;
            return {
              id: s.id,
              title: { english: s.name, romaji: s.name },
              format: 'TV',
              seasonYear: releaseYear,
              startDate: releaseYear ? { year: releaseYear } : undefined,
              averageScore: s.vote_average ? Math.round(s.vote_average * 10) : undefined,
              description: s.overview,
              coverImage: {
                large: getTMDBImageUrl(s.poster_path, 'w500') || undefined,
                medium: getTMDBImageUrl(s.poster_path, 'w185') || undefined,
              },
              bannerImage: getTMDBImageUrl(s.backdrop_path, 'w780') || undefined,
              siteUrl: `https://www.themoviedb.org/tv/${s.id}`,
            };
          });
          searchCacheRef.current.set(cacheKey, mapped);
          setSearchResults(mapped);
          setSelectedIndex(0);
        } else {
          const res = await searchAnime(trimmed, controller.signal);
          searchCacheRef.current.set(cacheKey, res);
          setSearchResults(res);
          setSelectedIndex(0);
        }
      } catch (err: unknown) {
        const errObj = err as { name?: string; message?: string };
        if (errObj?.name !== 'AbortError') {
          console.error('Search error:', err);
          setSearchError(errObj?.message || 'Search failed. Please check your connection or API key.');
          setSearchResults([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsSearching(false);
        }
      }
    }, delay);

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [searchQuery, parsedQuery, suiteMode, activeTMDBKey, onSelectTimeline, onSelectSuiteMode]);

  return {
    searchQuery,
    setSearchQuery,
    searchResults,
    setSearchResults,
    isSearching,
    searchError,
    selectedIndex,
    setSelectedIndex,
    parsedQuery,
    inGraphMatches,
    selectableItems,
    markPasted: () => {
      isPastedRef.current = true;
    },
  };
}
