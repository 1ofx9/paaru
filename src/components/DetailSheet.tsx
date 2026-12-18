import React, { useEffect, useState, useRef, type ReactNode } from 'react';
import { X, ExternalLink, Star, Calendar, Building2, Film, Tv, ChevronLeft, ChevronRight, Copy, Check } from 'lucide-react';
import type { AnimeNodeData } from '../types/anime';
import type { SuiteMode } from '../types/media';
import { formatMediaType, formatEpisodeCount, formatSynopsis, safeExternalUrl } from '../utils/formatters';
import { Tooltip } from './Tooltip';

interface DetailSheetProps {
  media: AnimeNodeData | null;
  onClose: () => void;
  suiteMode?: SuiteMode;
  positionLabel?: string;
  onPrev?: () => void;
  onNext?: () => void;
}

interface StatCell {
  label: string;
  value: ReactNode;
}

export const DetailSheet: React.FC<DetailSheetProps> = ({
  media,
  onClose,
  suiteMode = 'anime',
  positionLabel,
  onPrev,
  onNext,
}) => {
  const [copiedKey, setCopiedKey] = useState<'primary' | 'romaji' | 'native' | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setCopiedKey(null);
  }, [media?.nodeKey]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleCopyTitle = async (text: string, key: 'primary' | 'romaji' | 'native') => {
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    try {
      if (!navigator.clipboard?.writeText) return;
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      copyTimerRef.current = setTimeout(() => {
        setCopiedKey(null);
        copyTimerRef.current = null;
      }, 1500);
    } catch {
      // Ignore clipboard write errors
    }
  };

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const isEditing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        Boolean(target?.isContentEditable);
      if (isEditing || e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft' && onPrev) {
        e.preventDefault();
        onPrev();
      } else if (e.key === 'ArrowRight' && onNext) {
        e.preventDefault();
        onNext();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, onPrev, onNext]);

  if (!media) return null;

  const isMovieSuite = suiteMode === 'movies' || (media.format === 'MOVIE' && suiteMode !== 'anime');
  const isShowSuite = suiteMode === 'shows';
  const isAnimeSuite = suiteMode === 'anime';

  const englishTitle = media.title?.english;
  const romajiTitle = media.title?.romaji;
  const nativeTitle = media.title?.native;
  const primaryTitle = englishTitle || romajiTitle || 'Unknown Title';

  const mainStudio =
    media.studios?.edges?.find((e) => e.isMain)?.node?.name ||
    media.studios?.edges?.[0]?.node?.name;

  const isCurrent = media.watchStatus === 'CURRENT' || media.watchStatus === 'REPEATING';
  const isRepeating = media.watchStatus === 'REPEATING';
  const isPlanning = media.watchStatus === 'PLANNING';
  const isNextUp = media.isNextUp;

  const cleanDescription = formatSynopsis(media.description);

  const formattedRuntime = media.duration
    ? `${Math.floor(media.duration / 60) > 0 ? `${Math.floor(media.duration / 60)}h ` : ''}${media.duration % 60}m`
    : 'Feature';

  const ratingCell = (formattedValue: string): ReactNode => (
    <span className="flex items-center gap-1">
      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
      {formattedValue}
    </span>
  );

  const stats: StatCell[] = isMovieSuite
    ? [
        { label: 'Runtime', value: formattedRuntime },
        { label: 'Released', value: media.seasonYear || '—' },
        {
          label: 'Rating',
          value: ratingCell(media.averageScore ? `${(media.averageScore / 10).toFixed(1)}` : '—'),
        },
        { label: 'Format', value: 'Movie' },
      ]
    : isShowSuite
    ? [
        { label: 'Episodes', value: media.episodes ? `${media.episodes} EPS` : 'Season' },
        { label: 'Year', value: media.seasonYear || '—' },
        {
          label: 'Rating',
          value: ratingCell(media.averageScore ? `${(media.averageScore / 10).toFixed(1)}` : '—'),
        },
        { label: 'Type', value: media.format === 'SPECIAL' ? 'Special' : 'Series' },
      ]
    : [
        { label: 'Format', value: formatMediaType(media.format) },
        {
          label: media.format === 'MOVIE' ? 'Runtime' : 'Episodes',
          value:
            media.format === 'MOVIE'
              ? formattedRuntime
              : isCurrent && typeof media.userProgress === 'number'
              ? `${media.userProgress}/${media.episodes || '?'}`
              : formatEpisodeCount(media.episodes, media.status),
        },
        {
          label: 'Score',
          value: ratingCell(media.averageScore ? `${media.averageScore}%` : '—'),
        },
        { label: 'Year', value: media.seasonYear || '—' },
      ];

  return (
    <div className="fixed inset-0 z-50 overflow-hidden pointer-events-auto flex flex-col justify-end sm:justify-start">
      <div
        className="absolute inset-0 bg-black/50 sm:bg-black/20 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      <div className="fixed inset-x-0 bottom-0 sm:inset-x-auto sm:inset-y-0 sm:right-0 max-w-full flex sm:pl-6 pointer-events-none">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="detail-sheet-title"
          className="w-full sm:w-screen sm:max-w-lg lg:max-w-xl max-h-[90dvh] sm:max-h-full rounded-t-3xl sm:rounded-none bg-[#0c0c0e] border-t sm:border-t-0 sm:border-l border-white/10 shadow-2xl flex flex-col text-zinc-100 relative pointer-events-auto overflow-hidden select-text animate-in slide-in-from-bottom sm:slide-in-from-right duration-200"
        >
          <div className="sm:hidden absolute top-2 inset-x-0 mx-auto w-10 h-1 rounded-full bg-white/40 backdrop-blur-sm z-30" />

          {(positionLabel || onPrev || onNext) && (
            <div className="absolute top-4 left-4 z-30 h-8 rounded-full bg-black/60 backdrop-blur-md border border-white/20 flex items-center px-1 gap-0.5 text-white shadow-lg">
              <Tooltip content="Previous" kbd="←" side="bottom">
                <button
                  type="button"
                  onClick={onPrev}
                  disabled={!onPrev}
                  aria-label="Previous entry"
                  className="w-6 h-6 rounded-full flex items-center justify-center text-zinc-200 hover:text-white hover:bg-white/15 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </Tooltip>
              {positionLabel && (
                <span className="px-1.5 text-[11px] font-sans tabular-nums text-zinc-200 select-none">
                  {positionLabel}
                </span>
              )}
              <Tooltip content="Next" kbd="→" side="bottom">
                <button
                  type="button"
                  onClick={onNext}
                  disabled={!onNext}
                  aria-label="Next entry"
                  className="w-6 h-6 rounded-full flex items-center justify-center text-zinc-200 hover:text-white hover:bg-white/15 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </Tooltip>
            </div>
          )}

          <Tooltip content="Close" kbd="Esc" side="left">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close details"
              className="absolute top-4 right-4 z-30 w-8 h-8 rounded-full bg-black/60 hover:bg-black/80 backdrop-blur-md text-white border border-white/20 flex items-center justify-center transition-all cursor-pointer shadow-lg active:scale-95"
            >
              <X className="w-4 h-4" />
            </button>
          </Tooltip>

          <div className="relative h-36 sm:h-44 w-full bg-zinc-900 shrink-0 overflow-hidden">
            {media.bannerImage ? (
              <img
                src={media.bannerImage}
                alt=""
                decoding="async"
                className="w-full h-full object-cover opacity-45 scale-105"
              />
            ) : (
              <div className="w-full h-full bg-linear-to-br from-zinc-800 to-zinc-950" />
            )}
            <div className="absolute inset-0 bg-linear-to-t from-[#0c0c0e] via-[#0c0c0e]/60 to-transparent" />
          </div>

          <div className="px-5 -mt-16 relative z-10 flex gap-4 items-end pb-3">
            <div className="w-24 sm:w-28 aspect-2/3 rounded-2xl overflow-hidden bg-zinc-900 border-2 border-white/15 shadow-2xl shrink-0">
              <img
                src={media.coverImage?.large || media.coverImage?.medium}
                alt=""
                decoding="async"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="min-w-0 flex-1 pb-1">
              {isAnimeSuite ? (
                isNextUp ? (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-violet-500/20 border border-violet-500/25 text-[#c4b5fd] text-[11px] font-sans font-medium mb-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#c4b5fd]" />
                    Next Up
                  </div>
                ) : isCurrent ? (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-500/25 text-amber-300 text-[11px] font-sans tabular-nums font-medium mb-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#fde68a]" />
                    {isRepeating ? 'Rewatching' : 'Watching'}
                    {typeof media.userProgress === 'number' && (
                      <span className="opacity-80 font-normal">
                        ({media.userProgress}/{media.episodes || '?'})
                      </span>
                    )}
                  </div>
                ) : isPlanning ? (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sky-500/20 border border-sky-500/25 text-sky-300 text-[11px] font-sans font-medium mb-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#bae6fd]" />
                    Planning
                  </div>
                ) : null
              ) : isMovieSuite ? (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/8 border border-white/10 text-zinc-300 text-[11px] font-sans font-medium mb-1.5">
                  <Film className="w-3 h-3 text-zinc-500" />
                  Movie
                </div>
              ) : (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/8 border border-white/10 text-zinc-300 text-[11px] font-sans font-medium mb-1.5">
                  <Tv className="w-3 h-3 text-zinc-500" />
                  TV Series
                </div>
              )}

              <div className="flex items-start gap-2">
                <h2
                  id="detail-sheet-title"
                  className="flex-1 min-w-0 font-heading text-xl sm:text-2xl font-bold tracking-tight text-white leading-snug line-clamp-2 select-text cursor-text"
                >
                  {primaryTitle}
                </h2>
                <Tooltip content={copiedKey === 'primary' ? 'Copied' : 'Copy title'} side="left">
                  <button
                    type="button"
                    onClick={() => handleCopyTitle(primaryTitle, 'primary')}
                    aria-label="Copy primary title"
                    className="mt-0.5 p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                  >
                    {copiedKey === 'primary' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </Tooltip>
              </div>

              {isAnimeSuite && englishTitle && romajiTitle && englishTitle !== romajiTitle && (
                <div className="group/alt flex items-center gap-1.5 mt-0.5">
                  <p className="text-xs text-zinc-400 truncate select-text cursor-text">
                    {romajiTitle}
                  </p>
                  <Tooltip content={copiedKey === 'romaji' ? 'Copied' : 'Copy title'} side="top">
                    <button
                      type="button"
                      onClick={() => handleCopyTitle(romajiTitle, 'romaji')}
                      aria-label="Copy romaji title"
                      className="p-0.5 rounded text-zinc-500 hover:text-zinc-200 opacity-60 group-hover/alt:opacity-100 transition-opacity cursor-pointer shrink-0"
                    >
                      {copiedKey === 'romaji' ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                  </Tooltip>
                </div>
              )}
              {isAnimeSuite && nativeTitle && (
                <div className="group/native flex items-center gap-1.5 mt-0.5">
                  <p className="text-[11px] text-zinc-500 truncate font-sans select-text cursor-text">
                    {nativeTitle}
                  </p>
                  <Tooltip content={copiedKey === 'native' ? 'Copied' : 'Copy title'} side="top">
                    <button
                      type="button"
                      onClick={() => handleCopyTitle(nativeTitle, 'native')}
                      aria-label="Copy native title"
                      className="p-0.5 rounded text-zinc-500 hover:text-zinc-200 opacity-60 group-hover/native:opacity-100 transition-opacity cursor-pointer shrink-0"
                    >
                      {copiedKey === 'native' ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                  </Tooltip>
                </div>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-3 space-y-4">
            <div className="grid grid-cols-4 gap-2 text-center p-2.5 rounded-2xl bg-white/4 border border-white/10 font-sans tabular-nums">
              {stats.map((cell, idx) => (
                <div
                  key={cell.label}
                  className={`flex flex-col items-center justify-center py-1 ${
                    idx > 0 ? 'border-l border-white/10' : ''
                  }`}
                >
                  <span className="text-[9px] uppercase tracking-wider text-zinc-500 font-semibold mb-0.5">
                    {cell.label}
                  </span>
                  <span className="text-xs font-bold text-zinc-200">
                    {cell.value}
                  </span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="flex items-center gap-2 p-2.5 rounded-xl bg-white/2 border border-white/5">
                <Calendar className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                <div className="min-w-0">
                  <span className="text-[10px] text-zinc-500 block leading-tight font-sans">
                    {isMovieSuite ? 'Release Year' : isShowSuite ? 'Broadcast' : 'Season'}
                  </span>
                  <span className="font-semibold text-zinc-200 capitalize truncate block">
                    {isAnimeSuite && media.season ? `${media.season.toLowerCase()} ` : ''}
                    {media.seasonYear || '—'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 p-2.5 rounded-xl bg-white/2 border border-white/5">
                <Building2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                <div className="min-w-0">
                  <span className="text-[10px] text-zinc-500 block leading-tight font-sans">
                    {isMovieSuite ? 'Studio / Production' : isShowSuite ? 'Network' : 'Studio'}
                  </span>
                  <span className="font-semibold text-zinc-200 truncate block">
                    {mainStudio || '—'}
                  </span>
                </div>
              </div>
            </div>

            {media.genres && media.genres.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-xs font-heading text-zinc-200 block font-semibold">
                  Genres
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {media.genres.map((g) => (
                    <span
                      key={g}
                      className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-[11px] text-zinc-300 font-medium font-sans"
                    >
                      {g}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <span className="text-xs font-heading text-zinc-200 block font-semibold">
                {isMovieSuite ? 'Plot' : isShowSuite ? 'Overview' : 'Synopsis'}
              </span>
              <p className="text-sm text-zinc-300 leading-relaxed font-normal whitespace-pre-line">
                {cleanDescription}
              </p>
            </div>

            {media.trailer && media.trailer.site === 'youtube' && Boolean(media.trailer.id) && /^[a-zA-Z0-9_-]+$/.test(media.trailer.id!) && (
              <div className="space-y-1.5 pt-1">
                <span className="text-xs font-heading text-zinc-200 block font-semibold">
                  Trailer
                </span>
                <div className="aspect-video w-full rounded-2xl overflow-hidden border border-white/10 bg-black shadow-md">
                  <iframe
                    src={`https://www.youtube-nocookie.com/embed/${media.trailer.id}`}
                    title="Trailer"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    sandbox="allow-scripts allow-same-origin allow-presentation"
                    allowFullScreen
                    className="w-full h-full border-0"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="p-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-white/10 bg-[#0c0c0e] flex items-center gap-2">
            {isMovieSuite || isShowSuite ? (
              <a
                href={
                  safeExternalUrl(media.siteUrl, ['themoviedb.org']) ||
                  `https://www.themoviedb.org/search?query=${encodeURIComponent(primaryTitle)}`
                }
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 hover:text-white flex items-center justify-center gap-1.5 text-xs font-medium transition-colors shadow-xs"
              >
                <span>View on TMDB</span>
                <ExternalLink className="w-3.5 h-3.5 text-zinc-400" />
              </a>
            ) : (
              <>
                {safeExternalUrl(media.siteUrl, ['anilist.co']) && (
                  <a
                    href={safeExternalUrl(media.siteUrl, ['anilist.co'])!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 hover:text-white flex items-center justify-center gap-1.5 text-xs font-medium transition-colors shadow-xs"
                  >
                    <span>AniList</span>
                    <ExternalLink className="w-3.5 h-3.5 text-zinc-400" />
                  </a>
                )}
                {typeof media.idMal === 'number' && Number.isSafeInteger(media.idMal) && media.idMal > 0 && (
                  <a
                    href={`https://myanimelist.net/anime/${media.idMal}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 hover:text-white flex items-center justify-center gap-1.5 text-xs font-medium transition-colors shadow-xs"
                  >
                    <span>MyAnimeList</span>
                    <ExternalLink className="w-3.5 h-3.5 text-zinc-400" />
                  </a>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
