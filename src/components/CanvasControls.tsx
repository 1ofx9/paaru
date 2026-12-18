import React, { useState, useEffect, useRef } from 'react';
import { useReactFlow } from '@xyflow/react';
import { ZoomIn, ZoomOut, Maximize2, Home, Share2, Check, LayoutGrid, Columns } from 'lucide-react';
import type { ViewMode } from '../types/anime';
import type { SuiteMode } from '../types/media';
import { Tooltip } from './Tooltip';

interface CanvasControlsProps {
  onCenterNextUp?: () => void;
  hasNextUp?: boolean;
  onResetToEmpty?: () => void;
  viewMode: ViewMode;
  onToggleViewMode: () => void;
  suiteMode?: SuiteMode;
  hasOpenDialog?: boolean;
}

export const CanvasControls: React.FC<CanvasControlsProps> = ({
  onCenterNextUp,
  hasNextUp,
  onResetToEmpty,
  viewMode,
  onToggleViewMode,
  suiteMode = 'anime',
  hasOpenDialog = false,
}) => {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (hasOpenDialog || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const isEditing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        Boolean(target?.isContentEditable);
      if (isEditing) return;

      if (e.key === 'v' || e.key === 'V') {
        e.preventDefault();
        onToggleViewMode();
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        fitView({
          padding:
            window.innerWidth < 640
              ? { top: '165px', x: '24px', bottom: '84px' }
              : { top: '175px', x: '48px', bottom: '84px' },
          minZoom: 0.45,
          maxZoom: 1.25,
          duration: 350,
        });
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [hasOpenDialog, onToggleViewMode, fitView]);

  const handleShare = async () => {
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard API unavailable');
      }
      await navigator.clipboard.writeText(window.location.href);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
    copyTimerRef.current = setTimeout(() => {
      setCopyState('idle');
      copyTimerRef.current = null;
    }, 1800);
  };

  return (
    <div className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] sm:bottom-6 right-4 sm:right-6 z-30 flex items-center gap-1.5 sm:gap-2 p-1.5 sm:p-2 bg-zinc-950/70 backdrop-blur-md border border-white/10 rounded-full shadow-2xl pointer-events-auto transition-colors">
      {onResetToEmpty && (
        <div className="hidden sm:flex sm:items-center">
          <Tooltip content="Home" kbd="Esc">
            <button
              type="button"
              onClick={onResetToEmpty}
              aria-label="Back to search"
              className="w-9.5 h-9.5 rounded-full bg-transparent hover:bg-white/8 text-zinc-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <Home className="w-4.5 h-4.5" />
            </button>
          </Tooltip>
          <div className="w-px h-5 bg-white/10 mx-0.5" />
        </div>
      )}

      <Tooltip content={viewMode === 'compact' ? 'Cards' : 'Posters'} kbd="V">
        <button
          type="button"
          onClick={onToggleViewMode}
          aria-label={viewMode === 'compact' ? 'Switch to detailed view' : 'Switch to poster view'}
          className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            viewMode === 'compact'
              ? 'bg-white text-zinc-950 shadow-xs'
              : 'bg-transparent hover:bg-white/8 text-zinc-300 hover:text-white'
          }`}
        >
          {viewMode === 'compact' ? <Columns className="w-4.5 h-4.5" /> : <LayoutGrid className="w-4.5 h-4.5" />}
        </button>
      </Tooltip>

      <Tooltip
        content={
          copyState === 'copied' ? 'Copied' : copyState === 'failed' ? 'Copy failed' : 'Copy link'
        }
      >
        <button
          type="button"
          onClick={handleShare}
          aria-label="Share timeline link"
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-transparent hover:bg-white/8 text-zinc-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer relative"
        >
          {copyState === 'copied' ? (
            <Check className="w-4.5 h-4.5 text-emerald-400" />
          ) : (
            <Share2 className={`w-4.5 h-4.5 ${copyState === 'failed' ? 'text-red-400' : ''}`} />
          )}
        </button>
      </Tooltip>

      <div className="hidden sm:block w-px h-5 bg-white/10 mx-0.5" />

      <div className="hidden sm:contents">
        <Tooltip content="Zoom in">
          <button
            type="button"
            onClick={() => zoomIn({ duration: 250 })}
            aria-label="Zoom in"
            className="w-9.5 h-9.5 rounded-full bg-transparent hover:bg-white/8 text-zinc-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <ZoomIn className="w-4.5 h-4.5" />
          </button>
        </Tooltip>

        <Tooltip content="Zoom out">
          <button
            type="button"
            onClick={() => zoomOut({ duration: 250 })}
            aria-label="Zoom out"
            className="w-9.5 h-9.5 rounded-full bg-transparent hover:bg-white/8 text-zinc-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <ZoomOut className="w-4.5 h-4.5" />
          </button>
        </Tooltip>
      </div>

      <Tooltip content="Fit graph" kbd="F">
        <button
          type="button"
          onClick={() =>
            fitView({
              padding:
                window.innerWidth < 640
                  ? { top: '165px', x: '24px', bottom: '84px' }
                  : { top: '175px', x: '48px', bottom: '84px' },
              minZoom: 0.45,
              maxZoom: 1.25,
              duration: 350,
            })
          }
          aria-label="Fit timeline to screen"
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-transparent hover:bg-white/8 text-zinc-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
        >
          <Maximize2 className="w-4.5 h-4.5" />
        </button>
      </Tooltip>

      {suiteMode === 'anime' && hasNextUp && onCenterNextUp && (
        <Tooltip content="Next up">
          <button
            onClick={onCenterNextUp}
            className="px-3 h-8.5 rounded-full bg-white/8 hover:bg-white/[0.14] text-zinc-100 text-xs font-sans font-medium flex items-center gap-1.5 transition-colors border border-white/10 ml-0.5 cursor-pointer"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#c4b5fd]" />
            <span>Next</span>
          </button>
        </Tooltip>
      )}
    </div>
  );
};
