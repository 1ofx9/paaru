import React, { useState, useEffect } from 'react';
import { User, X, RefreshCw, AlertCircle, LogOut } from 'lucide-react';
import type { AniListUser } from '../../types/anime';
import { Tooltip } from '../Tooltip';

interface AniListUserMenuProps {
  user: AniListUser | null;
  userName: string;
  isLoadingUser: boolean;
  userError?: string | null;
  isOpen: boolean;
  onToggleOpen: () => void;
  onClose: () => void;
  onClearUserError?: () => void;
  onSyncUser: (name: string) => Promise<boolean> | void;
  onRefreshUser: () => void;
  onLogoutUser: () => void;
  containerRef: React.RefObject<HTMLDivElement | null>;
}

export const AniListUserMenu: React.FC<AniListUserMenuProps> = ({
  user,
  userName,
  isLoadingUser,
  userError,
  isOpen,
  onToggleOpen,
  onClose,
  onClearUserError,
  onSyncUser,
  onRefreshUser,
  onLogoutUser,
  containerRef,
}) => {
  const [inputUsername, setInputUsername] = useState(userName);

  useEffect(() => {
    setInputUsername(userName);
  }, [userName]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inputUsername.trim()) {
      onClearUserError?.();
      const success = await onSyncUser(inputUsername.trim());
      if (success) {
        onClose();
      }
    }
  };

  return (
    <div ref={containerRef}>
      {user ? (
        <Tooltip content={`${user.name} (AniList)`} side="bottom">
          <button
            type="button"
            onClick={onToggleOpen}
            aria-label={`AniList account: ${user.name}`}
            aria-expanded={isOpen}
            className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full border overflow-hidden flex items-center justify-center transition-all cursor-pointer active:scale-95 shrink-0 ${
              isOpen
                ? 'border-white ring-2 ring-white/20 shadow-xs'
                : 'border-white/10 hover:border-white/30'
            }`}
          >
            {user.avatar?.medium ? (
              <img
                src={user.avatar.medium}
                alt={user.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-zinc-700 text-zinc-200 flex items-center justify-center text-xs font-bold">
                {user.name.charAt(0).toUpperCase()}
              </div>
            )}
          </button>
        </Tooltip>
      ) : (
        <Tooltip content="AniList" side="bottom">
          <button
            type="button"
            onClick={onToggleOpen}
            aria-label="Connect AniList account"
            aria-expanded={isOpen}
            className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full border text-xs font-medium flex items-center justify-center transition-all cursor-pointer active:scale-95 shrink-0 ${
              isOpen
                ? 'bg-white text-zinc-950 border-white shadow-xs'
                : 'bg-transparent border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-white/6'
            }`}
          >
            <User className="w-4 h-4" />
          </button>
        </Tooltip>
      )}

      {isOpen && (
        <div className="absolute right-0 sm:right-3 top-full mt-3 w-64 max-w-[calc(100vw-2rem)] max-h-[calc(100dvh-8.5rem)] overflow-y-auto bg-[#09090b] border border-white/10 rounded-2xl shadow-2xl p-2.5 z-50 flex flex-col gap-1.5 text-xs animate-in fade-in zoom-in-95 duration-150">
          {user ? (
            <>
              <div className="flex items-center gap-2.5 px-2 pt-1 pb-2 border-b border-white/10">
                {user.avatar?.medium ? (
                  <img
                    src={user.avatar.medium}
                    alt={user.name}
                    className="w-9 h-9 rounded-full object-cover border border-white/10 shrink-0"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-zinc-800 text-zinc-200 flex items-center justify-center text-sm font-heading font-semibold shrink-0">
                    {user.name.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-heading font-semibold text-zinc-100 truncate">
                    {user.name}
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] font-sans text-zinc-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                    <span>AniList synced</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close AniList account menu"
                  className="text-zinc-400 hover:text-zinc-200 cursor-pointer p-1 rounded-lg hover:bg-white/5 self-start transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex flex-col gap-0.5 pt-0.5">
                <button
                  type="button"
                  onClick={onRefreshUser}
                  disabled={isLoadingUser}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-sans font-medium text-zinc-200 hover:text-white hover:bg-white/5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <span>{isLoadingUser ? 'Syncing list...' : 'Sync list'}</span>
                  <RefreshCw className={`w-3.5 h-3.5 text-zinc-400 ${isLoadingUser ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onLogoutUser();
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-sans text-zinc-400 hover:text-red-400 hover:bg-red-500/8 transition-colors cursor-pointer"
                >
                  <span>Disconnect</span>
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          ) : (
            <div className="p-1 flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-heading text-zinc-100 font-semibold">
                  Connect AniList
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onClearUserError?.();
                  }}
                  aria-label="Close AniList login"
                  className="text-zinc-400 hover:text-zinc-200 cursor-pointer p-1 rounded-lg hover:bg-white/5 transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-2.5">
                <input
                  type="text"
                  placeholder="AniList username"
                  aria-label="AniList username"
                  value={inputUsername}
                  onChange={(e) => {
                    setInputUsername(e.target.value);
                    if (userError) onClearUserError?.();
                  }}
                  autoFocus
                  className="w-full px-3 py-2 text-xs font-sans bg-white/4 text-zinc-100 placeholder-zinc-500 rounded-xl border border-white/10 focus:outline-none focus:border-white transition-colors"
                />

                <p className="text-[11px] font-sans text-zinc-400 leading-snug">
                  Sync your watched status and episode progress.
                </p>

                {userError && (
                  <div className="p-2 rounded-xl bg-red-500/15 border border-red-500/25 text-red-400 text-[11px] leading-tight flex items-start gap-1.5 font-sans">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{userError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={!inputUsername.trim() || isLoadingUser}
                  className="w-full py-2 px-3 rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 text-xs font-sans font-semibold disabled:opacity-40 transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                >
                  {isLoadingUser ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Syncing...</span>
                    </>
                  ) : (
                    'Connect'
                  )}
                </button>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
