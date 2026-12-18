import React from 'react';
import {
  Search,
  Loader2,
  Heart,
  ArrowUpDown,
  History,
  Crosshair,
  ExternalLink,
  AlertCircle,
  ArrowUpRight,
} from 'lucide-react';
import type { Node as FlowNode } from '@xyflow/react';
import { hasTMDBKey } from '../../api/tmdb';
import type {
  AnimeNodeData,
  AniListMedia,
  SearchHistoryItem,
  UserMediaListEntry,
} from '../../types/anime';
import type { SuiteMode } from '../../types/media';
import type { ParsedSearchQuery } from '../../utils/searchParser';
import { TMDBKeySetupForm } from './TMDBKeyMenu';
import { MediaResultRow } from './MediaResultRow';

interface SearchDropdownProps {
  hasActiveAnime: boolean;
  suiteMode: SuiteMode;
  searchQuery: string;
  parsedQuery: ParsedSearchQuery;
  isSearching: boolean;
  searchError: string | null;
  searchResults: AniListMedia[];
  inGraphMatches: FlowNode<AnimeNodeData>[];
  selectedIndex: number;
  onSelectIndex: (idx: number) => void;
  favorites: SearchHistoryItem[];
  recents: SearchHistoryItem[];
  userEntries?: Map<number, UserMediaListEntry> | null;
  onFocusNode: (nodeId: string) => void;
  onSelectMediaItem: (item: SearchHistoryItem) => void;
  onToggleFavorite: (item: SearchHistoryItem) => void;
  onRemoveRecent: (id: number) => void;
  onClearAllRecents: () => void;
  onTMDBKeyChanged: (key: string) => void;
}

export const SearchDropdown: React.FC<SearchDropdownProps> = ({
  hasActiveAnime,
  suiteMode,
  searchQuery,
  parsedQuery,
  isSearching,
  searchError,
  searchResults,
  inGraphMatches,
  selectedIndex,
  onSelectIndex,
  favorites,
  recents,
  userEntries,
  onFocusNode,
  onSelectMediaItem,
  onToggleFavorite,
  onRemoveRecent,
  onClearAllRecents,
  onTMDBKeyChanged,
}) => {
  const hasSearchResults = searchQuery.trim().length > 0;
  const missingTMDBKey = suiteMode !== 'anime' && !hasTMDBKey();

  return (
    <div
      className={`${
        hasActiveAnime ? 'absolute left-1/2 -translate-x-1/2 top-full mt-2' : 'relative mt-3'
      } w-[calc(100vw-32px)] sm:w-136 max-w-xl bg-[#0c0c0e]/95 backdrop-blur-xl border border-white/10 rounded-2xl shadow-[0_25px_60px_rgba(0,0,0,0.95)] overflow-hidden z-50 flex flex-col animate-in fade-in zoom-in-95 duration-150`}
    >
      {missingTMDBKey ? (
        <div className="p-4 sm:p-5 flex flex-col gap-3">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-0.5">
              <h4 className="text-xs font-heading font-semibold text-zinc-100">
                TMDB API key required
              </h4>
              <p className="text-[11px] font-sans text-zinc-400 leading-snug">
                Enter your Read Access Token or v3 key to search {suiteMode === 'movies' ? 'Movies' : 'Shows'}.
              </p>
            </div>
            <a
              href="https://www.themoviedb.org/settings/api"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 text-[11px] font-sans text-zinc-400 hover:text-zinc-100 transition-colors shrink-0 pt-0.5"
            >
              <span>Get a key</span>
              <ArrowUpRight className="w-3 h-3" />
            </a>
          </div>

          <TMDBKeySetupForm onSaved={onTMDBKeyChanged} />
        </div>
      ) : hasSearchResults ? (
        <>
          {suiteMode === 'anime' &&
            (parsedQuery.type !== 'text' || parsedQuery.format_in || parsedQuery.seasonYear) && (
              <div className="px-3 py-1.5 bg-white/4 border-b border-white/5 flex flex-wrap items-center gap-2 text-[10px] font-mono text-zinc-300">
                {parsedQuery.type === 'anilist_url' && (
                  <span className="flex items-center gap-1 text-zinc-100">
                    <ExternalLink className="w-3 h-3" /> AniList URL (ID #{parsedQuery.id})
                  </span>
                )}
                {parsedQuery.type === 'mal_url' && (
                  <span className="flex items-center gap-1 text-zinc-100">
                    <ExternalLink className="w-3 h-3" /> MyAnimeList URL (ID #{parsedQuery.idMal})
                  </span>
                )}
                {parsedQuery.type === 'numeric_id' && (
                  <span className="flex items-center gap-1 text-zinc-100">
                    Direct ID Match: #{parsedQuery.id}
                  </span>
                )}
                {parsedQuery.format_in && (
                  <span className="px-1.5 py-0.5 rounded bg-white/10 uppercase font-semibold">
                    Format: {parsedQuery.format_in.join(', ')}
                  </span>
                )}
                {parsedQuery.seasonYear && (
                  <span className="px-1.5 py-0.5 rounded bg-white/10">
                    Year: {parsedQuery.seasonYear}
                  </span>
                )}
              </div>
            )}

          <div role="listbox" aria-label="Search results" className="max-h-[min(21.25rem,calc(100dvh-13rem))] overflow-y-auto p-2">
            {searchError ? (
              <div className="py-6 px-4 text-center text-xs text-red-400 flex items-center justify-center gap-2 font-sans">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{searchError}</span>
              </div>
            ) : isSearching && searchResults.length === 0 && inGraphMatches.length === 0 ? (
              <div className="py-6 text-center text-xs text-zinc-500 flex items-center justify-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-zinc-500" />
                <span>
                  Searching {suiteMode === 'movies' ? 'movies' : suiteMode === 'shows' ? 'TV shows' : 'anime'}...
                </span>
              </div>
            ) : searchResults.length === 0 && inGraphMatches.length === 0 ? (
              <div className="py-8 text-center text-xs text-zinc-500 font-sans">
                No {suiteMode === 'movies' ? 'movies' : suiteMode === 'shows' ? 'TV shows' : 'anime'} found matching "{searchQuery}"
              </div>
            ) : (
              <div className="space-y-1">
                {inGraphMatches.length > 0 && (
                  <div className="mb-2">
                    <div className="px-2.5 py-1 text-[11px] font-semibold text-zinc-100 font-heading flex items-center gap-1.5">
                      <Crosshair className="w-3 h-3" />
                      In this graph
                    </div>
                    <div className="space-y-0.5 mt-0.5">
                      {inGraphMatches.map((node, idx) => {
                        const title = node.data.title.english || node.data.title.romaji || 'Unknown Title';
                        const subTitle =
                          node.data.title.english &&
                          node.data.title.romaji &&
                          node.data.title.english !== node.data.title.romaji
                            ? node.data.title.romaji
                            : null;
                        const cover =
                          typeof node.data.coverImage === 'string'
                            ? node.data.coverImage
                            : node.data.coverImage?.large || node.data.coverImage?.medium;

                        return (
                          <MediaResultRow
                            key={`node-${node.id}`}
                            id={node.data.id}
                            title={title}
                            subTitle={subTitle}
                            coverImage={cover}
                            format={node.data.format}
                            seasonYear={node.data.seasonYear}
                            episodes={node.data.episodes}
                            averageScore={node.data.averageScore}
                            suiteMode={suiteMode}
                            userEntries={userEntries}
                            isSelected={selectedIndex === idx}
                            selectedLabel="Jump"
                            onMouseEnter={() => onSelectIndex(idx)}
                            onClick={() => onFocusNode(node.id)}
                          />
                        );
                      })}
                    </div>
                  </div>
                )}

                {searchResults.length > 0 && (
                  <div>
                    {inGraphMatches.length > 0 && (
                      <div className="px-2.5 py-1 text-[11px] font-semibold text-zinc-400 font-heading flex items-center gap-1.5">
                        <Search className="w-3 h-3" />
                        {suiteMode === 'movies' ? 'Movies' : suiteMode === 'shows' ? 'TV Shows' : 'All Anime'}
                      </div>
                    )}
                    <div className="space-y-0.5 mt-0.5">
                      {searchResults.map((item, searchIdx) => {
                        const overallIndex = inGraphMatches.length + searchIdx;
                        const title = item.title.english || item.title.romaji || 'Unknown Title';
                        const subTitle =
                          item.title.english &&
                          item.title.romaji &&
                          item.title.english !== item.title.romaji
                            ? item.title.romaji
                            : null;
                        const cover = item.coverImage?.large || item.coverImage?.medium;

                        return (
                          <MediaResultRow
                            key={item.id}
                            id={item.id}
                            title={title}
                            subTitle={subTitle}
                            coverImage={cover}
                            format={item.format}
                            seasonYear={item.seasonYear}
                            episodes={item.episodes}
                            status={item.status}
                            averageScore={item.averageScore}
                            suiteMode={suiteMode}
                            userEntries={userEntries}
                            isSelected={overallIndex === selectedIndex}
                            selectedLabel="Open"
                            isFavorite={favorites.some((f) => f.id === item.id)}
                            showFavoriteButton
                            onMouseEnter={() => onSelectIndex(overallIndex)}
                            onClick={() =>
                              onSelectMediaItem({
                                id: item.id,
                                title,
                                coverImage: cover,
                                format: item.format,
                                seasonYear: item.seasonYear,
                                mode: suiteMode,
                              })
                            }
                            onToggleFavorite={() =>
                              onToggleFavorite({
                                id: item.id,
                                title,
                                coverImage: cover,
                                format: item.format,
                                seasonYear: item.seasonYear,
                                mode: suiteMode,
                              })
                            }
                          />
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="hidden sm:flex px-4 py-2 bg-black/40 border-t border-white/5 items-center justify-between text-[10px] text-zinc-500 font-sans">
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1">
                <ArrowUpDown className="w-3 h-3 text-zinc-400" /> Navigate
              </span>
              <span className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.2 bg-zinc-900 border border-zinc-800 rounded font-mono text-zinc-400">
                  ↵
                </kbd>{' '}
                Select
              </span>
            </div>
            <span>ESC to close</span>
          </div>
        </>
      ) : (
        <div className="max-h-[min(21.25rem,calc(100dvh-13rem))] overflow-y-auto p-2 space-y-2">
          {favorites.length > 0 && (
            <div>
              <div className="px-3 py-1.5 text-xs font-semibold text-rose-400 font-heading flex items-center gap-1.5">
                <Heart className="w-3.5 h-3.5 fill-rose-500 text-rose-500" />
                Favorites
              </div>
              <div className="space-y-1 mt-0.5">
                {favorites.map((item) => (
                  <MediaResultRow
                    key={`fav-${item.id}`}
                    id={item.id}
                    title={item.title}
                    coverImage={item.coverImage}
                    format={item.format}
                    seasonYear={item.seasonYear}
                    suiteMode={suiteMode}
                    userEntries={userEntries}
                    compact
                    isFavorite
                    showFavoriteButton
                    onClick={() => onSelectMediaItem(item)}
                    onToggleFavorite={() => onToggleFavorite(item)}
                  />
                ))}
              </div>
            </div>
          )}

          {recents.length > 0 && (
            <div>
              <div className="px-3 py-1.5 text-xs font-semibold text-zinc-400 font-heading flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5" />
                  Recent
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onClearAllRecents();
                  }}
                  className="text-[10px] text-zinc-400 hover:text-zinc-300 cursor-pointer font-sans normal-case"
                >
                  Clear
                </button>
              </div>
              <div className="space-y-1 mt-0.5">
                {recents.map((item) => (
                  <MediaResultRow
                    key={`rec-${item.id}`}
                    id={item.id}
                    title={item.title}
                    coverImage={item.coverImage}
                    format={item.format}
                    seasonYear={item.seasonYear}
                    suiteMode={suiteMode}
                    userEntries={userEntries}
                    compact
                    isFavorite={favorites.some((f) => f.id === item.id)}
                    showFavoriteButton
                    showRemoveButton
                    onClick={() => onSelectMediaItem(item)}
                    onToggleFavorite={() => onToggleFavorite(item)}
                    onRemove={() => onRemoveRecent(item.id)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
