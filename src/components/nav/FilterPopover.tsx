import React from 'react';
import { Filter } from 'lucide-react';
import type { GraphFilterOptions } from '../../types/anime';
import type { SuiteMode } from '../../types/media';
import { Tooltip } from '../Tooltip';

interface FilterPopoverProps {
  suiteMode: SuiteMode;
  filters: GraphFilterOptions;
  isOpen: boolean;
  onToggleOpen: () => void;
  onUpdateFilters: (filters: Partial<GraphFilterOptions>) => void;
  containerRef: React.RefObject<HTMLDivElement | null>;
}

interface FilterOptionConfig {
  key: keyof Omit<GraphFilterOptions, 'orderMode'>;
  label: string;
  activeClass: string;
  dotClass: string;
}

const FILTER_CONFIGS: Record<SuiteMode, FilterOptionConfig[]> = {
  movies: [
    {
      key: 'releasedOnly',
      label: 'Released Only',
      activeClass: 'bg-white/15 text-white font-medium',
      dotClass: 'bg-white',
    },
    {
      key: 'mainStoryOnly',
      label: 'Main Saga Only',
      activeClass: 'bg-white/15 text-white font-medium',
      dotClass: 'bg-white',
    },
    {
      key: 'hideSpinOffs',
      label: 'Hide Spin-offs',
      activeClass: 'bg-white/15 text-white font-medium',
      dotClass: 'bg-[#a7f3d0]',
    },
  ],
  shows: [
    {
      key: 'mainStoryOnly',
      label: 'Regular Seasons',
      activeClass: 'bg-white/15 text-white font-medium',
      dotClass: 'bg-white',
    },
    {
      key: 'releasedOnly',
      label: 'Aired Only',
      activeClass: 'bg-white/15 text-white font-medium',
      dotClass: 'bg-white',
    },
    {
      key: 'hideSpinOffs',
      label: 'Hide Specials & Extras',
      activeClass: 'bg-white/15 text-white font-medium',
      dotClass: 'bg-[#a7f3d0]',
    },
  ],
  anime: [
    {
      key: 'mainStoryOnly',
      label: 'Main Story Only',
      activeClass: 'bg-white/15 text-white font-medium',
      dotClass: 'bg-white',
    },
    {
      key: 'hideSpinOffs',
      label: 'Hide Spin-offs',
      activeClass: 'bg-white/15 text-white font-medium',
      dotClass: 'bg-[#a7f3d0]',
    },
    {
      key: 'hideSpecials',
      label: 'Hide OVAs & Specials',
      activeClass: 'bg-white/15 text-white font-medium',
      dotClass: 'bg-[#bae6fd]',
    },
    {
      key: 'unwatchedOnly',
      label: 'Unwatched Only',
      activeClass: 'bg-white/15 text-white font-medium',
      dotClass: 'bg-[#fde68a]',
    },
  ],
};

export const FilterPopover: React.FC<FilterPopoverProps> = ({
  suiteMode,
  filters,
  isOpen,
  onToggleOpen,
  onUpdateFilters,
  containerRef,
}) => {
  const hasActiveFilters =
    filters.mainStoryOnly ||
    filters.hideSpinOffs ||
    Boolean(filters.hideSpecials) ||
    Boolean(filters.releasedOnly) ||
    filters.unwatchedOnly ||
    filters.orderMode === 'chronological';

  const options = FILTER_CONFIGS[suiteMode];

  return (
    <div ref={containerRef}>
      <Tooltip content="Filters" side="bottom">
        <button
          type="button"
          onClick={onToggleOpen}
          aria-label="Timeline Filters"
          aria-expanded={isOpen}
          className={`relative w-8 h-8 sm:w-9 sm:h-9 rounded-full border text-xs font-medium flex items-center justify-center transition-all cursor-pointer active:scale-95 shrink-0 ${
            hasActiveFilters
              ? 'bg-white text-zinc-950 border-white shadow-xs'
              : 'bg-transparent border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-white/6'
          }`}
        >
          <Filter className="w-4 h-4" />
          {hasActiveFilters && (
            <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-zinc-950" />
          )}
        </button>
      </Tooltip>

      {isOpen && (
        <div className="absolute right-0 sm:right-3 top-full mt-3 w-58 max-w-[calc(100vw-2rem)] max-h-[calc(100dvh-8.5rem)] overflow-y-auto bg-[#09090b] border border-white/10 rounded-2xl shadow-2xl p-2.5 z-50 flex flex-col gap-1 text-xs animate-in fade-in zoom-in-95 duration-150">
          <span className="text-xs font-heading text-zinc-200 px-3 pt-2 pb-1 font-semibold block">
            Filters
          </span>

          {options.map((opt) => {
            const active = Boolean(filters[opt.key]);
            return (
              <button
                key={opt.key}
                type="button"
                aria-pressed={active}
                onClick={() => onUpdateFilters({ [opt.key]: !active })}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-sans transition-colors cursor-pointer ${
                  active
                    ? opt.activeClass
                    : 'text-zinc-300 hover:text-white hover:bg-white/5'
                }`}
              >
                <span>{opt.label}</span>
                <span
                  className={`w-2 h-2 rounded-full ${
                    active ? opt.dotClass : 'bg-zinc-700'
                  }`}
                />
              </button>
            );
          })}

          <div className="mt-1 pt-1.5 border-t border-white/10">
            <span className="text-xs font-heading text-zinc-200 px-3 py-1 font-semibold block">
              Order
            </span>
            <div className="grid grid-cols-2 gap-1 px-1 py-1 bg-white/5 rounded-xl">
              <button
                type="button"
                onClick={() => onUpdateFilters({ orderMode: 'release' })}
                className={`py-1.5 text-[11px] font-sans font-medium rounded-lg transition-colors cursor-pointer ${
                  filters.orderMode === 'release'
                    ? 'bg-zinc-800 text-white shadow-xs'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {suiteMode === 'movies' ? 'Release Date' : suiteMode === 'shows' ? 'Broadcast' : 'Release'}
              </button>
              <button
                type="button"
                onClick={() => onUpdateFilters({ orderMode: 'chronological' })}
                className={`py-1.5 text-[11px] font-sans font-medium rounded-lg transition-colors cursor-pointer ${
                  filters.orderMode === 'chronological'
                    ? 'bg-zinc-800 text-white shadow-xs'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {suiteMode === 'movies' ? 'Story Order' : suiteMode === 'shows' ? 'Timeline' : 'Chronological'}
              </button>
            </div>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() =>
                onUpdateFilters({
                  mainStoryOnly: false,
                  hideSpinOffs: false,
                  hideSpecials: false,
                  releasedOnly: false,
                  unwatchedOnly: false,
                  orderMode: 'release',
                })
              }
              className="mt-1 pt-2 border-t border-white/10 text-[11px] font-sans text-zinc-400 hover:text-white py-1 text-center w-full cursor-pointer transition-colors"
            >
              Reset all filters
            </button>
          )}
        </div>
      )}
    </div>
  );
};
