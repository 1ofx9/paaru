import React from 'react';
import type { SuiteMode } from '../../types/media';

interface SuiteModeTabsProps {
  suiteMode: SuiteMode;
  hasActiveAnime: boolean;
  onSelectSuiteMode: (mode: SuiteMode) => void;
}

const MODES: Array<{ id: SuiteMode; label: string }> = [
  { id: 'anime', label: 'Anime' },
  { id: 'movies', label: 'Movies' },
  { id: 'shows', label: 'Shows' },
];

export const SuiteModeTabs: React.FC<SuiteModeTabsProps> = ({
  suiteMode,
  hasActiveAnime,
  onSelectSuiteMode,
}) => {
  const activeIndex = MODES.findIndex((m) => m.id === suiteMode);

  return (
    <div
      role="tablist"
      aria-label="Media category"
      className={`relative ${
        hasActiveAnime ? 'mb-2.5 sm:mb-3' : 'mb-4 sm:mb-5'
      } p-1 text-xs sm:text-sm w-68 sm:w-76 pointer-events-auto flex items-center rounded-full bg-white/5 border border-white/10 font-sans font-medium text-zinc-400 backdrop-blur-md shadow-xs select-none transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]`}
    >
      <div
        className="absolute top-1 bottom-1 rounded-full bg-zinc-800 shadow-xs transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] pointer-events-none"
        style={{
          width: 'calc((100% - 8px) / 3)',
          left:
            activeIndex === 0
              ? '4px'
              : activeIndex === 1
              ? 'calc(4px + (100% - 8px) / 3)'
              : 'calc(4px + 2 * (100% - 8px) / 3)',
        }}
      />
      {MODES.map((mode) => {
        const isActive = suiteMode === mode.id;
        return (
          <button
            key={mode.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onSelectSuiteMode(mode.id)}
            className={`relative z-10 flex-1 px-3 sm:px-4 py-1.5 sm:py-2 text-center rounded-full transition-colors duration-200 cursor-pointer ${
              isActive
                ? 'text-white font-semibold'
                : 'hover:text-zinc-200'
            }`}
          >
            {mode.label}
          </button>
        );
      })}
    </div>
  );
};
