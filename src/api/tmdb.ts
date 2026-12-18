import { idbGetCached, idbSetCached, withSignal } from '../utils/db';

const TMDB_API_BASE = 'https://api.themoviedb.org/3';
const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p';
const SEARCH_CACHE_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const DETAILS_CACHE_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours
const MAX_TMDB_RETRIES = 2;

const tmdbInFlight = new Map<string, Promise<unknown>>();

function deduplicateTMDB<T>(
  key: string,
  factory: () => Promise<T>,
  signal?: AbortSignal
): Promise<T> {
  let pending = tmdbInFlight.get(key) as Promise<T> | undefined;
  if (!pending) {
    pending = factory().finally(() => {
      tmdbInFlight.delete(key);
    });
    tmdbInFlight.set(key, pending);
  }
  return withSignal(pending, signal);
}

const TMDB_KEY_STORAGE_KEY = 'paaru_tmdb_key';

export function getTMDBKey(): string {
  try {
    const sessionKey = sessionStorage.getItem(TMDB_KEY_STORAGE_KEY);
    if (sessionKey && sessionKey.trim()) return sessionKey.trim();
    const customKey = localStorage.getItem(TMDB_KEY_STORAGE_KEY);
    if (customKey && customKey.trim()) return customKey.trim();
  } catch {
    // Ignore storage access errors
  }
  return import.meta.env.VITE_TMDB_API_KEY || '';
}

export function isSessionOnlyTMDBKey(): boolean {
  try {
    return Boolean(sessionStorage.getItem(TMDB_KEY_STORAGE_KEY)?.trim());
  } catch {
    return false;
  }
}

export function hasTMDBKey(): boolean {
  return Boolean(getTMDBKey());
}

export function sanitizeTMDBKey(key: string): string {
  return key.trim().replace(/[^a-zA-Z0-9_.-]/g, '');
}

export function setTMDBKey(key: string, sessionOnly = false): void {
  const sanitized = sanitizeTMDBKey(key);
  try {
    sessionStorage.removeItem(TMDB_KEY_STORAGE_KEY);
    localStorage.removeItem(TMDB_KEY_STORAGE_KEY);
    if (sanitized) {
      if (sessionOnly) {
        sessionStorage.setItem(TMDB_KEY_STORAGE_KEY, sanitized);
      } else {
        localStorage.setItem(TMDB_KEY_STORAGE_KEY, sanitized);
      }
    }
  } catch {
    // Ignore storage access errors
  }
}

export interface TMDBMovie {
  id: number;
  title: string;
  original_title?: string;
  overview?: string;
  release_date?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  vote_average?: number;
  runtime?: number | null;
  status?: string;
  genres?: { id: number; name: string }[];
  production_companies?: { id: number; name: string }[];
  belongs_to_collection?: {
    id: number;
    name: string;
    poster_path?: string | null;
    backdrop_path?: string | null;
  } | null;
  videos?: {
    results: {
      key: string;
      site: string;
      type: string;
    }[];
  };
}

interface TMDBCollectionPart {
  id: number;
  title: string;
  overview?: string;
  release_date?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  vote_average?: number;
}

interface TMDBCollection {
  id: number;
  name: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  parts: TMDBCollectionPart[];
}

interface TMDBTVSeason {
  id: number;
  name: string;
  season_number: number;
  episode_count: number;
  air_date?: string | null;
  poster_path?: string | null;
  overview?: string;
}

export interface TMDBTVShow {
  id: number;
  name: string;
  original_name?: string;
  overview?: string;
  first_air_date?: string;
  last_air_date?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  vote_average?: number;
  number_of_seasons?: number;
  number_of_episodes?: number;
  status?: string;
  genres?: { id: number; name: string }[];
  networks?: { id: number; name: string }[];
  seasons?: TMDBTVSeason[];
  videos?: {
    results: {
      key: string;
      site: string;
      type: string;
    }[];
  };
}

export function getTMDBImageUrl(
  path: string | null | undefined,
  size: 'w185' | 'w342' | 'w500' | 'w780' | 'original' = 'w500'
): string | null {
  if (!path) return null;
  return `${TMDB_IMAGE_BASE}/${size}${path}`;
}

function isReadAccessToken(key: string): boolean {
  return key.startsWith('eyJ') && key.includes('.');
}

export interface TMDBKeyValidationResult {
  valid: boolean;
  sanitized: string;
  error?: string;
}

export async function validateTMDBKey(
  rawKey: string,
  signal?: AbortSignal
): Promise<TMDBKeyValidationResult> {
  const sanitized = sanitizeTMDBKey(rawKey);
  if (!sanitized) {
    return {
      valid: false,
      sanitized: '',
      error: 'Enter a TMDB Read Access Token or v3 API key.',
    };
  }

  const url = new URL(`${TMDB_API_BASE}/authentication`);
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (isReadAccessToken(sanitized)) {
    headers.Authorization = `Bearer ${sanitized}`;
  } else {
    url.searchParams.set('api_key', sanitized);
  }

  try {
    const res = await fetch(url.toString(), { headers, signal });
    if (res.ok) {
      return { valid: true, sanitized };
    }
    if (res.status === 401) {
      return {
        valid: false,
        sanitized,
        error: 'Invalid TMDB API key or Read Access Token.',
      };
    }
    const errJson = await res.json().catch(() => null);
    return {
      valid: false,
      sanitized,
      error: errJson?.status_message || `TMDB verification failed (${res.status}).`,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    return {
      valid: false,
      sanitized,
      error: 'Could not reach TMDB. Check your connection and try again.',
    };
  }
}

async function tmdbFetch<T>(
  endpoint: string,
  params: Record<string, string | number> = {},
  signal?: AbortSignal,
  retryCount = 0
): Promise<T> {
  const key = getTMDBKey();
  if (!key) {
    throw new Error('MISSING_TMDB_KEY');
  }

  const url = new URL(`${TMDB_API_BASE}${endpoint}`);
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (isReadAccessToken(key)) {
    headers.Authorization = `Bearer ${key}`;
  } else {
    url.searchParams.set('api_key', key);
  }

  for (const [k, val] of Object.entries(params)) {
    url.searchParams.set(k, String(val));
  }

  const res = await fetch(url.toString(), { headers, signal });

  if ((res.status === 429 || res.status >= 500) && retryCount < MAX_TMDB_RETRIES) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const retryAfter = res.headers.get('Retry-After');
    const parsedRetry = retryAfter ? Number.parseInt(retryAfter, 10) : NaN;
    const delayMs =
      Number.isFinite(parsedRetry) && parsedRetry > 0
        ? Math.min(10, parsedRetry) * 1000
        : (retryCount + 1) * 1000;

    await new Promise((r) => setTimeout(r, delayMs));
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    return tmdbFetch<T>(endpoint, params, signal, retryCount + 1);
  }

  if (!res.ok) {
    if (res.status === 401) {
      throw new Error('Invalid TMDB API key. Please check your key in TMDB API Settings.');
    }
    const errorJson = await res.json().catch(() => null);
    throw new Error(errorJson?.status_message || `TMDB API Error (${res.status})`);
  }

  return res.json();
}

export async function searchTMDBMovies(
  query: string,
  year?: number,
  signal?: AbortSignal
): Promise<TMDBMovie[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const cacheKey = `tmdb_search_movie_${trimmed.toLowerCase()}_${year || 'all'}`;
  const cached = await idbGetCached<TMDBMovie[]>(cacheKey, SEARCH_CACHE_TTL_MS);
  if (cached) return cached;

  const params: Record<string, string | number> = { query: trimmed };
  if (year && year > 1800) {
    params.primary_release_year = year;
  }

  return deduplicateTMDB(
    cacheKey,
    async () => {
      const data = await tmdbFetch<{ results: TMDBMovie[] }>('/search/movie', params);
      const results = data.results || [];
      await idbSetCached(cacheKey, results);
      return results;
    },
    signal
  );
}

export async function searchTMDBShows(
  query: string,
  year?: number,
  signal?: AbortSignal
): Promise<TMDBTVShow[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const cacheKey = `tmdb_search_tv_${trimmed.toLowerCase()}_${year || 'all'}`;
  const cached = await idbGetCached<TMDBTVShow[]>(cacheKey, SEARCH_CACHE_TTL_MS);
  if (cached) return cached;

  const params: Record<string, string | number> = { query: trimmed };
  if (year && year > 1800) {
    params.first_air_date_year = year;
  }

  return deduplicateTMDB(
    cacheKey,
    async () => {
      const data = await tmdbFetch<{ results: TMDBTVShow[] }>('/search/tv', params);
      const results = data.results || [];
      await idbSetCached(cacheKey, results);
      return results;
    },
    signal
  );
}

export async function fetchTMDBMovieDetails(id: number, signal?: AbortSignal): Promise<TMDBMovie> {
  const cacheKey = `tmdb_movie_${id}`;
  const cached = await idbGetCached<TMDBMovie>(cacheKey, DETAILS_CACHE_TTL_MS);
  if (cached) return cached;

  return deduplicateTMDB(
    cacheKey,
    async () => {
      const data = await tmdbFetch<TMDBMovie>(`/movie/${id}`, { append_to_response: 'videos' });
      await idbSetCached(cacheKey, data);
      return data;
    },
    signal
  );
}

export async function fetchTMDBCollection(collectionId: number, signal?: AbortSignal): Promise<TMDBCollection> {
  const cacheKey = `tmdb_collection_${collectionId}`;
  const cached = await idbGetCached<TMDBCollection>(cacheKey, DETAILS_CACHE_TTL_MS);
  if (cached) return cached;

  return deduplicateTMDB(
    cacheKey,
    async () => {
      const data = await tmdbFetch<TMDBCollection>(`/collection/${collectionId}`, {});
      await idbSetCached(cacheKey, data);
      return data;
    },
    signal
  );
}

export async function fetchTMDBTVDetails(id: number, signal?: AbortSignal): Promise<TMDBTVShow> {
  const cacheKey = `tmdb_tv_${id}`;
  const cached = await idbGetCached<TMDBTVShow>(cacheKey, DETAILS_CACHE_TTL_MS);
  if (cached) return cached;

  return deduplicateTMDB(
    cacheKey,
    async () => {
      const data = await tmdbFetch<TMDBTVShow>(`/tv/${id}`, { append_to_response: 'videos' });
      await idbSetCached(cacheKey, data);
      return data;
    },
    signal
  );
}
