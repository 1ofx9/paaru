import React from 'react';
import { Star, Heart, CornerDownLeft, Crosshair, Trash2 } from 'lucide-react';
import type { UserMediaListEntry } from '../../types/anime';
import type { SuiteMode } from '../../types/media';
import { formatMediaType, formatEpisodeCount } from '../../utils/formatters';
import { Tooltip } from '../Tooltip';
import { WatchlistBadge } from './WatchlistBadge';

interface MediaResultRowProps {
  id: number;
  title: string;
  subTitle?: string | null;
  coverImage?: string;
  format?: string;
  seasonYear?: number | null;
  episodes?: number | null;
  status?: string | null;
  averageScore?: number | null;
  suiteMode: SuiteMode;
  userEntries?: Map<number, UserMediaListEntry> | null;
  compact?: boolean;
  isSelected?: boolean;
  selectedLabel?: 'Jump' | 'Open';
  isFavorite?: boolean;
  showFavoriteButton?: boolean;
  showRemoveButton?: boolean;
  onMouseEnter?: () => void;
  onClick: () => void;
  onToggleFavorite?: () => void;
  onRemove?: () => void;
}

export const MediaResultRow: React.FC<MediaResultRowProps> = ({
  id,
  title,
  subTitle,
  coverImage,
  format,
  seasonYear,
  episodes,
  status,
  averageScore,
  suiteMode,
  userEntries,
  compact = false,
  isSelected = false,
  selectedLabel = 'Open',
  isFavorite = false,
  showFavoriteButton = false,
  showRemoveButton = false,
  onMouseEnter,
  onClick,
  onToggleFavorite,
  onRemove,
}) => {
  const scoreText = averageScore ? `${averageScore}%` : null;

  return (
    <div
      role={onMouseEnter ? 'option' : undefined}
      aria-selected={onMouseEnter ? isSelected : undefined}
      onMouseEnter={onMouseEnter}
      onClick={onClick}
      className={`${
        compact ? 'p-2 sm:p-2.5 rounded-xl' : 'p-2.5 sm:p-3 rounded-2xl'
      } cursor-pointer flex items-center ${
        compact ? 'gap-3' : 'gap-3 sm:gap-3.5'
      } transition-colors group ${
        isSelected
          ? selectedLabel === 'Jump'
            ? 'bg-white/15 text-white'
            : 'bg-white/8 text-white'
          : 'text-zinc-300 hover:bg-white/4'
      }`}
    >
      <img
        src={coverImage}
        alt=""
        decoding="async"
        className={`${
          compact
            ? 'w-10 h-13.5 sm:w-11 sm:h-15 rounded-lg'
            : 'w-12 h-16 sm:w-13 sm:h-18 rounded-xl'
        } object-cover bg-zinc-900 shrink-0 border border-white/10 shadow-xs`}
      />

      <div className="min-w-0 flex-1">
        <div
          className={`${
            compact ? 'text-xs sm:text-[13.5px]' : 'text-sm sm:text-[14.5px]'
          } font-semibold truncate leading-tight flex items-center gap-1.5 ${
            compact ? 'text-zinc-100' : ''
          }`}
        >
          <span className="truncate">{title}</span>
          <WatchlistBadge mediaId={id} suiteMode={suiteMode} userEntries={userEntries} />
        </div>

        {subTitle && (
          <div className="text-xs text-zinc-500 truncate leading-tight mt-0.5">
            {subTitle}
          </div>
        )}

        <div
          className={`flex items-center ${
            compact ? 'gap-1.5 mt-1 text-[11px]' : 'gap-2 mt-1.5 text-xs'
          } text-zinc-400 font-sans tabular-nums`}
        >
          <span className="uppercase font-semibold text-zinc-300">
            {formatMediaType(format)}
          </span>
          {seasonYear && <span>• {seasonYear}</span>}
          {!compact && selectedLabel === 'Jump' && episodes && <span>• {episodes} EPS</span>}
          {!compact && selectedLabel === 'Open' && suiteMode !== 'movies' && (
            <span>• {formatEpisodeCount(episodes, status)}</span>
          )}
        </div>
      </div>

      {compact ? (
        <div className="flex items-center gap-0.5 shrink-0">
          {showFavoriteButton && onToggleFavorite && (
            <Tooltip content={isFavorite ? 'Unpin' : 'Pin'} side="left">
              <button
                type="button"
                aria-label={
                  isFavorite ? `Remove ${title} from favorites` : `Add ${title} to favorites`
                }
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleFavorite();
                }}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  isFavorite
                    ? 'text-rose-500 hover:bg-rose-950/30'
                    : 'text-zinc-400 hover:text-rose-500 hover:bg-white/10'
                }`}
              >
                <Heart className={`w-4 h-4 ${isFavorite ? 'fill-rose-500 text-rose-500' : ''}`} />
              </button>
            </Tooltip>
          )}
          {showRemoveButton && onRemove && (
            <Tooltip content="Remove" side="left">
              <button
                type="button"
                aria-label={`Remove ${title} from recent searches`}
                onClick={(e) => {
                  e.stopPropagation();
                  onRemove();
                }}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-red-500 hover:bg-white/10 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </Tooltip>
          )}
        </div>
      ) : (
        <div className="shrink-0 flex flex-col items-end justify-between self-stretch py-0.5 font-sans tabular-nums text-xs">
          <div className="h-5 flex items-center gap-1 pr-1">
            {showFavoriteButton && onToggleFavorite && (
              <Tooltip
                content={isFavorite ? 'Unpin' : 'Pin'}
                side="left"
              >
                <button
                  type="button"
                  aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleFavorite();
                  }}
                  className={`p-1 rounded-md transition-colors cursor-pointer ${
                    isFavorite
                      ? 'text-rose-500 hover:bg-rose-950/30'
                      : 'text-zinc-400 hover:text-rose-500 hover:bg-white/10 opacity-70 group-hover:opacity-100'
                  }`}
                >
                  <Heart className={`w-3.5 h-3.5 ${isFavorite ? 'fill-rose-500 text-rose-500' : ''}`} />
                </button>
              </Tooltip>
            )}
            {isSelected && (
              <span
                className={`flex items-center gap-1 animate-in fade-in duration-100 ${
                  selectedLabel === 'Jump'
                    ? 'text-white font-medium'
                    : 'text-zinc-400 ml-1'
                }`}
              >
                <span>{selectedLabel}</span>
                {selectedLabel === 'Jump' ? (
                  <Crosshair className="w-3.5 h-3.5" />
                ) : (
                  <CornerDownLeft className="w-3.5 h-3.5 text-zinc-300" />
                )}
              </span>
            )}
          </div>
          {scoreText && (
            <span className="text-zinc-300 flex items-center gap-1 pr-1 font-semibold">
              <Star className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0" />
              {scoreText}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
