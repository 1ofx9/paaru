import React, { useEffect, useRef } from 'react';
import { X, Check, Key } from 'lucide-react';
import { Tooltip } from './Tooltip';
import type { SuiteMode } from '../types/media';

interface LegendModalProps {
  isOpen: boolean;
  onClose: () => void;
  suiteMode?: SuiteMode;
}

export const LegendModal: React.FC<LegendModalProps> = ({ isOpen, onClose, suiteMode = 'anime' }) => {
  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent | PointerEvent) {
      if (modalRef.current && !modalRef.current.contains(e.target as Node)) {
        onClose();
      }
    }
    if (isOpen) {
      document.addEventListener('pointerdown', handleClickOutside, true);
      return () => document.removeEventListener('pointerdown', handleClickOutside, true);
    }
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 pointer-events-auto transition-all backdrop-blur-xs">
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="legend-modal-title"
        className="w-full max-w-lg max-h-[88dvh] bg-[#0c0c0e] border border-white/10 rounded-2xl shadow-2xl relative text-zinc-100 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
      >
        <div className="flex items-center justify-between px-6 pt-5 pb-3 border-b border-white/6">
          <h3
            id="legend-modal-title"
            className="font-heading text-lg font-bold tracking-tight text-white"
          >
            {suiteMode === 'movies'
              ? 'Reading film maps'
              : suiteMode === 'shows'
              ? 'Reading series maps'
              : 'Reading the map'}
          </h3>
          <Tooltip content="Close" kbd="Esc" side="left">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close guide"
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </Tooltip>
        </div>

        <div className="overflow-y-auto px-6 py-5 space-y-6 text-xs font-sans">
          {suiteMode === 'anime' ? (
            <section className="space-y-2.5">
              <h4 className="font-heading text-[13px] font-semibold text-zinc-100">
                Watch status
              </h4>
              <div className="divide-y divide-white/6 border border-white/8 rounded-xl overflow-hidden">
                <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2.5 font-medium text-zinc-100">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#c4b5fd] shrink-0" />
                    Next Up
                  </span>
                  <span className="text-zinc-400 text-right">Ready to watch next</span>
                </div>

                <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2.5 font-medium text-zinc-100">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#fde68a] shrink-0" />
                    Watching
                  </span>
                  <span className="text-zinc-400 text-right">In progress on AniList</span>
                </div>

                <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2.5 font-medium text-zinc-100">
                    <Check className="w-3.5 h-3.5 text-[#a7f3d0] shrink-0 stroke-[2.5]" />
                    Completed
                  </span>
                  <span className="text-zinc-400 text-right">Finished</span>
                </div>

                <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2.5 font-medium text-zinc-100">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#bae6fd] shrink-0" />
                    Planning
                  </span>
                  <span className="text-zinc-400 text-right">Saved to plan-to-watch</span>
                </div>

                <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2.5 font-medium text-zinc-100">
                    <span className="w-2.5 h-2.5 rounded-full bg-zinc-600 shrink-0" />
                    Unwatched
                  </span>
                  <span className="text-zinc-400 text-right">Not started yet</span>
                </div>
              </div>
            </section>
          ) : (
            <section className="space-y-2.5">
              <h4 className="font-heading text-[13px] font-semibold text-zinc-100">
                Data source
              </h4>
              <div className="p-3.5 rounded-xl border border-white/8 space-y-2">
                <p className="text-zinc-300 leading-relaxed">
                  {suiteMode === 'movies'
                    ? 'Film collections, prequels, and crossover entries are pulled directly from TMDB.'
                    : 'Series seasons, specials, and spin-off shows are pulled directly from TMDB.'}
                </p>
                <div className="pt-2 border-t border-white/6 flex items-center gap-2 text-[11.5px] text-zinc-400">
                  <Key className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span>Use the Key button in the search bar to add your own free TMDB key.</span>
                </div>
              </div>
            </section>
          )}

          <section className="space-y-2.5">
            <h4 className="font-heading text-[13px] font-semibold text-zinc-100">
              Connections
            </h4>
            <div className="divide-y divide-white/6 border border-white/8 rounded-xl overflow-hidden">
              <div className="px-3.5 py-2.5 flex items-center gap-3.5">
                <span className="w-7 h-0.5 bg-[#c4b5fd] rounded-full shrink-0" />
                <div className="flex-1 flex items-baseline justify-between gap-3">
                  <span className="font-medium text-zinc-100">
                    {suiteMode === 'shows' ? 'Season / Sequel' : 'Sequel / Prequel'}
                  </span>
                  <span className="text-zinc-400 text-right">Main story order</span>
                </div>
              </div>

              <div className="px-3.5 py-2.5 flex items-center gap-3.5">
                <span className="w-7 border-t border-dashed border-[#a7f3d0] shrink-0" />
                <div className="flex-1 flex items-baseline justify-between gap-3">
                  <span className="font-medium text-zinc-100">Side Story / Spin-off</span>
                  <span className="text-zinc-400 text-right">
                    {suiteMode === 'shows' ? 'Specials and spin-offs' : 'Extras, OVAs, and spin-offs'}
                  </span>
                </div>
              </div>

              <div className="px-3.5 py-2.5 flex items-center gap-3.5">
                <span className="w-7 h-0.5 bg-[#fed7aa] rounded-full shrink-0" />
                <div className="flex-1 flex items-baseline justify-between gap-3">
                  <span className="font-medium text-zinc-100">Alternative</span>
                  <span className="text-zinc-400 text-right">Reboots or alternate versions</span>
                </div>
              </div>
            </div>
          </section>

          <section className="space-y-2.5">
            <h4 className="font-heading text-[13px] font-semibold text-zinc-100">
              Search tips
            </h4>
            <ul className="space-y-2 text-zinc-400 leading-relaxed">
              <li>
                <span className="font-medium text-zinc-200">Links & IDs: </span>
                {suiteMode === 'movies'
                  ? <>Paste a TMDB movie link or ID like <code className="px-1 py-0.5 bg-white/8 rounded font-mono text-[10.5px]">438631</code>.</>
                  : suiteMode === 'shows'
                  ? <>Paste a TMDB TV link or ID like <code className="px-1 py-0.5 bg-white/8 rounded font-mono text-[10.5px]">1396</code>.</>
                  : <>Paste an AniList or MAL link, or type an ID like <code className="px-1 py-0.5 bg-white/8 rounded font-mono text-[10.5px]">113415</code>.</>}
              </li>
              <li>
                <span className="font-medium text-zinc-200">Jump in graph: </span>
                Search while a map is open to center straight onto a specific entry.
              </li>
              <li>
                <span className="font-medium text-zinc-200">Inline filters: </span>
                {suiteMode === 'movies' ? (
                  <>Add a release year like <code className="px-1 py-0.5 bg-white/8 rounded font-mono text-[10.5px]">Dune 2021</code>.</>
                ) : suiteMode === 'shows' ? (
                  <>Add a premiere year like <code className="px-1 py-0.5 bg-white/8 rounded font-mono text-[10.5px]">Fargo 2014</code>.</>
                ) : (
                  <>Add a format or year like <code className="px-1 py-0.5 bg-white/8 rounded font-mono text-[10.5px]">fate movie</code>, <code className="px-1 py-0.5 bg-white/8 rounded font-mono text-[10.5px]">bleach 2022</code>, or <code className="px-1 py-0.5 bg-white/8 rounded font-mono text-[10.5px]">type:ova</code>.</>
                )}
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h4 className="font-heading text-[13px] font-semibold text-zinc-100">
              Shortcuts
            </h4>
            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center justify-between px-3 py-2 rounded-lg border border-white/8">
                <span className="text-zinc-400">Search</span>
                <span className="flex items-center gap-1 font-mono text-[10px]">
                  <kbd className="px-1.5 py-0.5 bg-zinc-900 border border-zinc-800 rounded">⌘K</kbd>
                  <span className="text-zinc-400 font-sans">/</span>
                  <kbd className="px-1.5 py-0.5 bg-zinc-900 border border-zinc-800 rounded">/</kbd>
                </span>
              </div>

              <div className="flex items-center justify-between px-3 py-2 rounded-lg border border-white/8">
                <span className="text-zinc-400">Move</span>
                <span className="flex items-center gap-1 font-mono text-[10px]">
                  <kbd className="px-1.5 py-0.5 bg-zinc-900 border border-zinc-800 rounded">↑</kbd>
                  <kbd className="px-1.5 py-0.5 bg-zinc-900 border border-zinc-800 rounded">↓</kbd>
                </span>
              </div>

              <div className="flex items-center justify-between px-3 py-2 rounded-lg border border-white/8">
                <span className="text-zinc-400">Open</span>
                <kbd className="px-1.5 py-0.5 bg-zinc-900 border border-zinc-800 rounded font-mono text-[10px]">Enter</kbd>
              </div>

              <div className="flex items-center justify-between px-3 py-2 rounded-lg border border-white/8">
                <span className="text-zinc-400">Close / Back</span>
                <kbd className="px-1.5 py-0.5 bg-zinc-900 border border-zinc-800 rounded font-mono text-[10px]">Esc</kbd>
              </div>

              <div className="flex items-center justify-between px-3 py-2 rounded-lg border border-white/8">
                <span className="text-zinc-400">Cards / Posters</span>
                <kbd className="px-1.5 py-0.5 bg-zinc-900 border border-zinc-800 rounded font-mono text-[10px]">V</kbd>
              </div>

              <div className="flex items-center justify-between px-3 py-2 rounded-lg border border-white/8">
                <span className="text-zinc-400">Fit graph</span>
                <kbd className="px-1.5 py-0.5 bg-zinc-900 border border-zinc-800 rounded font-mono text-[10px]">F</kbd>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
