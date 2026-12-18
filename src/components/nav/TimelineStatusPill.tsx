import React from 'react';
import { Loader2 } from 'lucide-react';
import type { TimelineStats } from '../../types/anime';
import type { SuiteMode } from '../../types/media';

interface TimelineStatusPillProps {
  isLoading?: boolean;
  progress?: {
    loaded: number;
    total: number;
    currentTitle: string;
    rateLimitSeconds?: number | null;
  } | null;
  suiteMode: SuiteMode;
  stats?: TimelineStats | null;
  nodeCount: number;
}

export const TimelineStatusPill: React.FC<TimelineStatusPillProps> = ({
  isLoading,
  progress,
  suiteMode,
  stats,
  nodeCount,
}) => {
  return (
    <div className="mt-2 sm:mt-2.5 flex flex-col items-center pointer-events-auto">
      {isLoading && progress ? (
        <div className="px-3.5 py-1.5 rounded-full bg-zinc-900/90 backdrop-blur-md border border-white/10 shadow-sm flex items-center gap-2 text-xs text-zinc-400 animate-in fade-in duration-150">
          {progress.rateLimitSeconds ? (
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse shrink-0" />
          ) : (
            <Loader2 className="w-3 h-3 text-zinc-500 animate-spin shrink-0" />
          )}
          <span className="font-medium text-zinc-200">
            {progress.loaded}/{progress.total}
          </span>
          <span className="text-zinc-700">•</span>
          <span className="max-w-45 sm:max-w-60 truncate text-zinc-400">
            {progress.currentTitle}
          </span>
        </div>
      ) : suiteMode === 'anime' && stats ? (
        <div className="px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-full bg-zinc-950/70 backdrop-blur-md border border-white/10 shadow-xl flex items-center gap-1.5 sm:gap-2 text-xs sm:text-[13px] font-sans tabular-nums text-zinc-400 select-none animate-in fade-in slide-in-from-top-1 duration-200">
          <span className="font-semibold text-zinc-100 shrink-0">
            {stats.completedEntries}/{stats.totalEntries} Watched
          </span>
          <span className="text-zinc-700">•</span>
          <span className="text-zinc-100 font-semibold shrink-0">
            {stats.percentComplete}%
          </span>
          <span className="text-zinc-700 hidden xs:inline">•</span>
          <span className="hidden xs:inline truncate">
            {stats.remainingEpisodes > 0
              ? `${stats.remainingEpisodes} EPS (~${stats.remainingHours}h remaining)`
              : 'Complete'}
          </span>
        </div>
      ) : suiteMode === 'movies' && nodeCount > 0 ? (
        <div className="px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-full bg-zinc-950/70 backdrop-blur-md border border-white/10 shadow-xl flex items-center gap-1.5 sm:gap-2 text-xs sm:text-[13px] font-sans tabular-nums text-zinc-400 select-none animate-in fade-in slide-in-from-top-1 duration-200">
          <span className="font-semibold text-zinc-100 shrink-0">
            {nodeCount} {nodeCount === 1 ? 'Movie' : 'Titles'}
          </span>
          <span className="text-zinc-700">•</span>
          <span className="text-zinc-100 font-semibold shrink-0">
            {nodeCount > 1 ? 'Film Saga' : 'Movie'}
          </span>
        </div>
      ) : suiteMode === 'shows' && nodeCount > 0 ? (
        <div className="px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-full bg-zinc-950/70 backdrop-blur-md border border-white/10 shadow-xl flex items-center gap-1.5 sm:gap-2 text-xs sm:text-[13px] font-sans tabular-nums text-zinc-400 select-none animate-in fade-in slide-in-from-top-1 duration-200">
          <span className="font-semibold text-zinc-100 shrink-0">
            {nodeCount} {nodeCount === 1 ? 'Entry' : 'Entries'}
          </span>
          <span className="text-zinc-700">•</span>
          <span className="text-zinc-100 font-semibold shrink-0">
            TV Series
          </span>
        </div>
      ) : null}
    </div>
  );
};
