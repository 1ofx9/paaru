import React from 'react';
import { Star } from 'lucide-react';
import type { UserMediaListEntry } from '../../types/anime';
import type { SuiteMode } from '../../types/media';

interface WatchlistBadgeProps {
  mediaId: number;
  suiteMode: SuiteMode;
  userEntries?: Map<number, UserMediaListEntry> | null;
}

export const WatchlistBadge: React.FC<WatchlistBadgeProps> = ({
  mediaId,
  suiteMode,
  userEntries,
}) => {
  if (suiteMode !== 'anime' || !userEntries) return null;
  const entry = userEntries.get(mediaId);
  if (!entry) return null;

  let label = '';
  let colorClasses = '';

  switch (entry.status) {
    case 'COMPLETED':
      label = 'Completed';
      colorClasses = 'bg-white/10 text-zinc-100 border-white/20';
      break;
    case 'CURRENT':
      label = entry.progress ? `Watching (${entry.progress} ep)` : 'Watching';
      colorClasses = 'bg-emerald-500/15 text-emerald-300 border-emerald-500/20';
      break;
    case 'REPEATING':
      label = entry.progress ? `Rewatching (${entry.progress} ep)` : 'Rewatching';
      colorClasses = 'bg-amber-500/15 text-amber-300 border-amber-500/20';
      break;
    case 'PLANNING':
      label = 'Plan to Watch';
      colorClasses = 'bg-blue-500/15 text-blue-300 border-blue-500/20';
      break;
    case 'PAUSED':
      label = 'Paused';
      colorClasses = 'bg-amber-500/15 text-amber-300 border-amber-500/20';
      break;
    case 'DROPPED':
      label = 'Dropped';
      colorClasses = 'bg-rose-500/15 text-rose-300 border-rose-500/20';
      break;
    default:
      label = entry.status;
      colorClasses = 'bg-zinc-500/15 text-zinc-300 border-zinc-500/20';
  }

  return (
    <span
      className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[9.5px] font-sans tabular-nums border font-medium ${colorClasses}`}
    >
      <span>{label}</span>
      {entry.score && entry.score > 0 ? (
        <span className="inline-flex items-center gap-0.5">
          <span>•</span>
          <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400 shrink-0" />
          <span>{entry.score}</span>
        </span>
      ) : null}
    </span>
  );
};
