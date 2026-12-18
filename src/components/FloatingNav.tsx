import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import {
  Search,
  HelpCircle,
  X,
  Loader2,
  Home,
} from 'lucide-react';
import type { Node as FlowNode } from '@xyflow/react';
import { getTMDBKey, hasTMDBKey } from '../api/tmdb';
import type {
  AnimeNodeData,
  AniListUser,
  GraphFilterOptions,
  SearchHistoryItem,
  UserMediaListEntry,
  TimelineStats,
} from '../types/anime';
import type { SuiteMode } from '../types/media';
import { Tooltip } from './Tooltip';
import { useSearchHistory } from '../hooks/useSearchHistory';
import { useMediaSearch } from '../hooks/useMediaSearch';
import { SuiteModeTabs } from './nav/SuiteModeTabs';
import { FilterPopover } from './nav/FilterPopover';
import { AniListUserMenu } from './nav/AniListUserMenu';
import { TMDBKeyMenu } from './nav/TMDBKeyMenu';
import { SearchDropdown } from './nav/SearchDropdown';
import { TimelineStatusPill } from './nav/TimelineStatusPill';

interface FloatingNavProps {
  user: AniListUser | null;
  userName: string;
  isLoadingUser: boolean;
  userError?: string | null;
  onClearUserError?: () => void;
  onSyncUser: (name: string) => Promise<boolean> | void;
  onRefreshUser: () => void;
  onLogoutUser: () => void;
  filters: GraphFilterOptions;
  onUpdateFilters: (filters: Partial<GraphFilterOptions>) => void;
  onOpenLegend: () => void;
  hasActiveAnime: boolean;
  onSelectTimeline: (id: number, mode?: SuiteMode) => void;
  onClearTimeline?: () => void;
  nodes?: FlowNode<AnimeNodeData>[];
  userEntries?: Map<number, UserMediaListEntry> | null;
  onFocusNode?: (nodeId: string) => void;
  suiteMode: SuiteMode;
  onSelectSuiteMode: (mode: SuiteMode) => void;
  timelineStats?: TimelineStats | null;
  isLoading?: boolean;
  progress?: {
    loaded: number;
    total: number;
    currentTitle: string;
    rateLimitSeconds?: number | null;
  } | null;
}

export const FloatingNav: React.FC<FloatingNavProps> = ({
  user,
  userName,
  isLoadingUser,
  userError,
  onClearUserError,
  onSyncUser,
  onRefreshUser,
  onLogoutUser,
  filters,
  onUpdateFilters,
  onOpenLegend,
  hasActiveAnime,
  onSelectTimeline,
  onClearTimeline,
  nodes,
  userEntries,
  onFocusNode,
  suiteMode,
  onSelectSuiteMode,
  timelineStats,
  isLoading,
  progress,
}) => {
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [isTMDBKeyModalOpen, setIsTMDBKeyModalOpen] = useState(false);
  const [activeTMDBKey, setActiveTMDBKey] = useState(getTMDBKey);
  const [isSearchFocused, setIsSearchFocused] = useState(false);

  const filterRef = useRef<HTMLDivElement>(null);
  const userModalRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchWrapperRef = useRef<HTMLDivElement>(null);
  const categoryMeasureRef = useRef<HTMLSpanElement>(null);
  const [categoryWidth, setCategoryWidth] = useState<number | undefined>(undefined);

  useLayoutEffect(() => {
    const updateWidth = () => {
      if (categoryMeasureRef.current) {
        setCategoryWidth(categoryMeasureRef.current.offsetWidth);
      }
    };
    updateWidth();
    void document.fonts?.ready?.then(updateWidth);
  }, [suiteMode]);

  const {
    recents,
    favorites,
    addToRecents,
    removeRecent,
    clearAllRecents,
    toggleFavorite,
  } = useSearchHistory(suiteMode);

  const {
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
    markPasted,
  } = useMediaSearch({
    suiteMode,
    activeTMDBKey,
    nodes,
    onSelectTimeline,
    onSelectSuiteMode,
  });

  const handleSelectMediaItem = (item: SearchHistoryItem) => {
    const itemMode = item.mode || suiteMode;
    addToRecents({ ...item, mode: itemMode });
    if (itemMode !== suiteMode) {
      onSelectSuiteMode(itemMode);
    }
    onSelectTimeline(item.id, itemMode);
    setSearchQuery('');
    setSearchResults([]);
    setIsSearchFocused(false);
    searchInputRef.current?.blur();
  };

  const handleFocusGraphNode = (nodeId: string) => {
    onFocusNode?.(nodeId);
    setIsSearchFocused(false);
    setSearchQuery('');
    setSearchResults([]);
    searchInputRef.current?.blur();
  };

  useEffect(() => {
    setIsFilterOpen(false);
    setIsUserModalOpen(false);
    setIsTMDBKeyModalOpen(false);
    setIsSearchFocused(false);
  }, [suiteMode]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === '/' && document.activeElement?.tagName !== 'INPUT') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent | PointerEvent) {
      const target = event.target as Node;
      if (filterRef.current && !filterRef.current.contains(target)) {
        setIsFilterOpen(false);
      }
      if (userModalRef.current && !userModalRef.current.contains(target)) {
        setIsUserModalOpen(false);
        setIsTMDBKeyModalOpen(false);
      }
      if (searchWrapperRef.current && !searchWrapperRef.current.contains(target)) {
        setSearchResults([]);
        setIsSearchFocused(false);
      }
    }

    document.addEventListener('pointerdown', handleClickOutside);
    return () => document.removeEventListener('pointerdown', handleClickOutside);
  }, [setSearchResults]);

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setSearchQuery('');
      setSearchResults([]);
      setIsSearchFocused(false);
      searchInputRef.current?.blur();
      return;
    }

    if (selectableItems.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % selectableItems.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + selectableItems.length) % selectableItems.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = selectableItems[selectedIndex] || selectableItems[0];
      if (!target) return;

      if (target.type === 'graph') {
        handleFocusGraphNode(target.id);
      } else {
        handleSelectMediaItem({
          id: target.media.id,
          title: target.media.title.english || target.media.title.romaji || 'Unknown Title',
          coverImage: target.media.coverImage?.large || target.media.coverImage?.medium,
          format: target.media.format,
          seasonYear: target.media.seasonYear,
          mode: suiteMode,
        });
      }
    }
  };

  const hasSearchResults = searchQuery.trim().length > 0;
  const showDropdown =
    !isTMDBKeyModalOpen &&
    !isUserModalOpen &&
    (hasSearchResults ||
      (isSearchFocused &&
        (favorites.length > 0 || recents.length > 0 || (suiteMode !== 'anime' && !hasTMDBKey()))));

  return (
    <header
      className={`fixed z-40 pointer-events-none left-1/2 -translate-x-1/2 transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] w-full px-3 sm:px-0 sm:w-fit ${
        hasActiveAnime
          ? 'top-[max(1rem,env(safe-area-inset-top))] sm:top-5 translate-y-0'
          : !hasActiveAnime && isSearchFocused
          ? 'top-[max(1.5rem,env(safe-area-inset-top))] sm:top-[calc(50%+8px)] sm:-translate-y-1/2'
          : 'top-[calc(50%+8px)] -translate-y-1/2 flex flex-col items-center justify-center'
      }`}
    >
      <div
        ref={searchWrapperRef}
        className="relative pointer-events-auto flex flex-col items-center w-full sm:w-auto transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
      >
        <div
          className={`flex flex-col items-center text-center select-none pointer-events-none transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            hasActiveAnime
              ? 'opacity-0 -translate-y-6 max-h-0 mb-0 overflow-hidden scale-95 pointer-events-none'
              : isSearchFocused
              ? 'opacity-0 -translate-y-2 max-h-0 mb-0 overflow-hidden sm:opacity-100 sm:translate-y-0 sm:max-h-40 sm:mb-6 sm:scale-100'
              : 'opacity-100 translate-y-0 max-h-40 mb-5 sm:mb-6 scale-100'
          }`}
        >
          <h1 className="flex items-baseline justify-center gap-2 sm:gap-2.5 text-5xl sm:text-6xl md:text-[64px] select-none leading-none">
            <span
              className="relative inline-flex items-baseline overflow-hidden py-1 transition-[width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
              style={categoryWidth ? { width: `${categoryWidth}px` } : undefined}
            >
              <span
                ref={categoryMeasureRef}
                key={suiteMode}
                className="font-editorial italic font-normal tracking-tight text-[1.14em] sm:text-[1.18em] text-zinc-400 lowercase pr-1.5 inline-block whitespace-nowrap animate-in fade-in-0 slide-in-from-bottom-2 duration-300"
              >
                {suiteMode === 'movies' ? 'movies' : suiteMode === 'shows' ? 'shows' : 'anime'}
              </span>
            </span>
            <span className="font-heading font-bold tracking-tight text-white uppercase">
              PAARU
            </span>
          </h1>
          <div className="relative overflow-hidden py-0.5">
            <p
              key={suiteMode}
              style={{ animationDelay: '45ms' }}
              className="mt-2 text-xs sm:text-[13.5px] text-zinc-400 font-sans tracking-normal max-w-xs sm:max-w-sm mx-auto leading-normal animate-in fade-in-0 slide-in-from-bottom-1 duration-300"
            >
              {suiteMode === 'movies'
                ? 'Sequels, prequels, and film sagas in order.'
                : suiteMode === 'shows'
                ? 'Seasons, specials, and spin-offs in order.'
                : 'Every season, film, and OVA in order.'}
            </p>
          </div>
        </div>

        <SuiteModeTabs
          suiteMode={suiteMode}
          hasActiveAnime={hasActiveAnime}
          onSelectSuiteMode={onSelectSuiteMode}
        />

        <div
          className={`relative bg-zinc-950/40 backdrop-blur-md border border-white/10 rounded-full flex items-center justify-between transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] w-full sm:w-auto ${
            hasActiveAnime
              ? 'px-3 sm:px-3.5 py-1.5 sm:py-2 min-h-10 sm:min-h-11.5 gap-1.5 sm:gap-2 shadow-2xl'
              : 'px-3.5 sm:px-4.5 py-2 sm:py-2.5 min-h-11 sm:min-h-13 gap-2 sm:gap-2.5 shadow-[0_20px_50px_rgba(0,0,0,0.85)]'
          }`}
        >
          <div className="flex items-center gap-1.5 sm:gap-2.5 pl-0.5 sm:pl-1 pr-1 flex-1 min-w-0">
            {hasActiveAnime && onClearTimeline && (
              <Tooltip content="Home" kbd="Esc" side="bottom">
                <button
                  type="button"
                  onClick={onClearTimeline}
                  aria-label="Back to search"
                  className="w-6.5 h-6.5 rounded-full text-zinc-500 hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer mr-0.5 shrink-0"
                >
                  <Home className="w-4 h-4" />
                </button>
              </Tooltip>
            )}
            <Search
              className={`text-zinc-500 shrink-0 ${
                hasActiveAnime ? 'w-4 h-4 sm:w-4.5 sm:h-4.5' : 'w-4.5 h-4.5 sm:w-5 sm:h-5'
              }`}
            />
            <div
              className={`relative flex-1 min-w-0 flex items-center transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                hasActiveAnime ? 'sm:w-48 sm:focus-within:w-68' : 'sm:w-64 sm:focus-within:w-84'
              }`}
            >
              {!searchQuery && (
                <span
                  key={`${suiteMode}-${hasActiveAnime ? 'active' : 'idle'}`}
                  aria-hidden="true"
                  className="pointer-events-none select-none absolute inset-0 flex items-center text-sm sm:text-base text-zinc-500 truncate animate-in fade-in-0 slide-in-from-bottom-1 duration-200"
                >
                  {hasActiveAnime
                    ? 'Search, jump, or paste...'
                    : suiteMode === 'movies'
                    ? 'Search movies, link or ID...'
                    : suiteMode === 'shows'
                    ? 'Search shows, link or ID...'
                    : 'Search anime, link or ID...'}
                </span>
              )}
              <input
                ref={searchInputRef}
                type="text"
                aria-label="Search media or jump to node"
                enterKeyHint="search"
                autoCapitalize="none"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                placeholder=""
                value={searchQuery}
                onFocus={() => {
                  setIsSearchFocused(true);
                  setIsFilterOpen(false);
                  setIsUserModalOpen(false);
                }}
                onPaste={markPasted}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                className="w-full bg-transparent text-sm sm:text-base text-zinc-100 focus:outline-none"
              />
            </div>
            {isSearching ? (
              <Loader2 className="w-4 h-4 text-zinc-500 animate-spin shrink-0" />
            ) : searchQuery ? (
              <Tooltip content="Clear" side="bottom">
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    setSearchQuery('');
                    setSearchResults([]);
                    setIsSearchFocused(true);
                    searchInputRef.current?.focus();
                  }}
                  className="text-zinc-400 hover:text-zinc-200 text-xs cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </Tooltip>
            ) : (
              <kbd className="hidden sm:inline-block px-1.5 py-0.5 rounded bg-white/4 border border-white/10 text-[11px] font-mono text-zinc-400 select-none">
                ⌘K
              </kbd>
            )}
          </div>

          <div className={`w-px bg-white/10 mx-0.5 ${hasActiveAnime ? 'h-5' : 'h-6'}`} />

          <FilterPopover
            suiteMode={suiteMode}
            filters={filters}
            isOpen={isFilterOpen}
            onToggleOpen={() => {
              const next = !isFilterOpen;
              setIsFilterOpen(next);
              if (next) {
                setIsUserModalOpen(false);
                setIsTMDBKeyModalOpen(false);
                setSearchResults([]);
                setIsSearchFocused(false);
              }
            }}
            onUpdateFilters={onUpdateFilters}
            containerRef={filterRef}
          />

          {suiteMode === 'anime' ? (
            <div key="anilist-action" className="animate-in fade-in-0 zoom-in-95 duration-200">
              <AniListUserMenu
                user={user}
                userName={userName}
                isLoadingUser={isLoadingUser}
                userError={userError}
                isOpen={isUserModalOpen}
                onToggleOpen={() => {
                  const next = !isUserModalOpen;
                  setIsUserModalOpen(next);
                  if (next) {
                    setIsFilterOpen(false);
                    setSearchResults([]);
                    onClearUserError?.();
                  }
                }}
                onClose={() => setIsUserModalOpen(false)}
                onClearUserError={onClearUserError}
                onSyncUser={onSyncUser}
                onRefreshUser={onRefreshUser}
                onLogoutUser={onLogoutUser}
                containerRef={userModalRef}
              />
            </div>
          ) : (
            <div key="tmdb-action" className="animate-in fade-in-0 zoom-in-95 duration-200">
              <TMDBKeyMenu
                isOpen={isTMDBKeyModalOpen}
                onToggleOpen={() => {
                  const next = !isTMDBKeyModalOpen;
                  setIsTMDBKeyModalOpen(next);
                  if (next) {
                    setIsFilterOpen(false);
                    setIsUserModalOpen(false);
                    setIsSearchFocused(false);
                    setSearchResults([]);
                    searchInputRef.current?.blur();
                  }
                }}
                onClose={() => setIsTMDBKeyModalOpen(false)}
                onKeyChanged={setActiveTMDBKey}
                containerRef={userModalRef}
              />
            </div>
          )}

          <Tooltip content="Guide" kbd="?" side="bottom">
            <button
              type="button"
              onClick={onOpenLegend}
              aria-label="Open legend and guide"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-transparent hover:bg-white/6 text-zinc-400 hover:text-zinc-200 flex items-center justify-center transition-all cursor-pointer active:scale-95 shrink-0"
            >
              <HelpCircle className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
            </button>
          </Tooltip>
        </div>

        {showDropdown && (
          <SearchDropdown
            hasActiveAnime={hasActiveAnime}
            suiteMode={suiteMode}
            searchQuery={searchQuery}
            parsedQuery={parsedQuery}
            isSearching={isSearching}
            searchError={searchError}
            searchResults={searchResults}
            inGraphMatches={inGraphMatches}
            selectedIndex={selectedIndex}
            onSelectIndex={setSelectedIndex}
            favorites={favorites}
            recents={recents}
            userEntries={userEntries}
            onFocusNode={handleFocusGraphNode}
            onSelectMediaItem={handleSelectMediaItem}
            onToggleFavorite={toggleFavorite}
            onRemoveRecent={removeRecent}
            onClearAllRecents={clearAllRecents}
            onTMDBKeyChanged={setActiveTMDBKey}
          />
        )}

        {hasActiveAnime &&
          !hasSearchResults &&
          !isSearchFocused &&
          !isFilterOpen &&
          !isUserModalOpen &&
          !isTMDBKeyModalOpen && (
            <TimelineStatusPill
              isLoading={isLoading}
              progress={progress}
              suiteMode={suiteMode}
              stats={timelineStats}
              nodeCount={nodes?.length || 0}
            />
          )}
      </div>
    </header>
  );
};
