import React, { useState } from 'react';
import { Key, X, Eye, EyeOff, ArrowUpRight, Check, Pencil, Trash2, RefreshCw, AlertCircle } from 'lucide-react';
import { getTMDBKey, setTMDBKey, hasTMDBKey, isSessionOnlyTMDBKey, validateTMDBKey } from '../../api/tmdb';
import { Tooltip } from '../Tooltip';

interface TMDBKeyMenuProps {
  isOpen: boolean;
  onToggleOpen: () => void;
  onClose: () => void;
  onKeyChanged: (newKey: string) => void;
  containerRef: React.RefObject<HTMLDivElement | null>;
}

const TMDBKeyInput: React.FC<{
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  centered?: boolean;
}> = ({ value, onChange, placeholder = 'Paste Read Access Token or v3 key', centered = false }) => {
  const [showKey, setShowKey] = useState(false);

  return (
    <div className="relative flex items-center">
      <input
        type={showKey ? 'text' : 'password'}
        placeholder={placeholder}
        aria-label="TMDB API key"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full pl-3 pr-9 py-2 text-xs font-mono bg-white/4 text-zinc-100 placeholder-zinc-500 rounded-xl border border-white/10 focus:outline-none focus:border-white transition-colors ${
          centered ? 'text-center' : ''
        }`}
      />
      <button
        type="button"
        onClick={() => setShowKey((prev) => !prev)}
        className="absolute right-2 text-zinc-400 hover:text-zinc-200 p-1 rounded-md transition-colors cursor-pointer"
        aria-label={showKey ? 'Hide API key' : 'Show API key'}
      >
        {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
};

interface TMDBKeySetupFormProps {
  initialKey?: string;
  initialSessionOnly?: boolean;
  onSaved: (sanitizedKey: string) => void;
  onBack?: () => void;
  showSavedNotice?: boolean;
}

export const TMDBKeySetupForm: React.FC<TMDBKeySetupFormProps> = ({
  initialKey = '',
  initialSessionOnly = false,
  onSaved,
  onBack,
  showSavedNotice = false,
}) => {
  const [inputKey, setInputKey] = useState(initialKey);
  const [sessionOnly, setSessionOnly] = useState(initialSessionOnly);
  const [isValidating, setIsValidating] = useState(false);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const key = inputKey.trim();
        if (!key || isValidating) return;

        setKeyError(null);
        setIsValidating(true);
        const result = await validateTMDBKey(key);
        setIsValidating(false);

        if (!result.valid) {
          setKeyError(result.error || 'Invalid TMDB key.');
          return;
        }

        setTMDBKey(result.sanitized, sessionOnly);
        if (showSavedNotice) {
          setSavedNotice(true);
        }
        onSaved(result.sanitized);
      }}
      className="flex flex-col gap-2.5"
    >
      <TMDBKeyInput
        value={inputKey}
        onChange={(val) => {
          setInputKey(val);
          setKeyError(null);
          setSavedNotice(false);
        }}
      />

      {keyError && (
        <div className="p-2 rounded-xl bg-red-500/15 border border-red-500/25 text-red-400 text-[11px] leading-tight flex items-start gap-1.5 font-sans">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{keyError}</span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-1 p-1 bg-white/5 rounded-xl">
        <button
          type="button"
          onClick={() => {
            setSessionOnly(false);
            setSavedNotice(false);
          }}
          className={`py-1.5 text-[11px] font-sans font-medium rounded-lg transition-colors cursor-pointer ${
            !sessionOnly ? 'bg-zinc-800 text-white shadow-xs' : 'text-zinc-400 hover:text-white'
          }`}
        >
          Keep saved
        </button>
        <button
          type="button"
          onClick={() => {
            setSessionOnly(true);
            setSavedNotice(false);
          }}
          className={`py-1.5 text-[11px] font-sans font-medium rounded-lg transition-colors cursor-pointer ${
            sessionOnly ? 'bg-zinc-800 text-white shadow-xs' : 'text-zinc-400 hover:text-white'
          }`}
        >
          Session only
        </button>
      </div>

      <p className="text-[11px] font-sans text-zinc-400 leading-snug">
        {sessionOnly
          ? 'Clears automatically when you close this tab.'
          : 'Saved in this browser across restarts.'}
      </p>

      <div className="flex items-center justify-between pt-2 border-t border-white/10">
        {savedNotice ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-sans text-emerald-400 font-medium">
            <Check className="w-3.5 h-3.5" />
            <span>Saved</span>
          </span>
        ) : onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="text-[11px] font-sans text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
          >
            Back
          </button>
        ) : (
          <span />
        )}

        <button
          type="submit"
          disabled={!inputKey.trim() || isValidating}
          className="py-1.5 px-3.5 rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 text-xs font-sans font-semibold disabled:opacity-40 transition-colors inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
        >
          {isValidating ? (
            <>
              <RefreshCw className="w-3 h-3 animate-spin" />
              <span>Checking...</span>
            </>
          ) : (
            'Save'
          )}
        </button>
      </div>
    </form>
  );
};

export const TMDBKeyMenu: React.FC<TMDBKeyMenuProps> = ({
  isOpen,
  onToggleOpen,
  onClose,
  onKeyChanged,
  containerRef,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const keyConfigured = hasTMDBKey();
  const isSession = isSessionOnlyTMDBKey();

  const handleOpenToggle = () => {
    if (!isOpen) {
      setIsEditing(!hasTMDBKey());
    }
    onToggleOpen();
  };

  return (
    <div ref={containerRef}>
      <Tooltip content="TMDB key" side="bottom">
        <button
          type="button"
          onClick={handleOpenToggle}
          aria-label="TMDB API Settings"
          aria-expanded={isOpen}
          className={`relative w-8 h-8 sm:w-9 sm:h-9 rounded-full border text-xs font-medium flex items-center justify-center transition-all cursor-pointer active:scale-95 shrink-0 ${
            isOpen
              ? 'bg-white text-zinc-950 border-white shadow-xs'
              : !keyConfigured
              ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
              : 'bg-transparent border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-white/6'
          }`}
        >
          <Key className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
          {!keyConfigured && (
            <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
          )}
        </button>
      </Tooltip>

      {isOpen && (
        <div className="absolute right-0 sm:right-3 top-full mt-3 w-76 max-w-[calc(100vw-2rem)] max-h-[calc(100dvh-8.5rem)] overflow-y-auto bg-[#09090b] border border-white/10 rounded-2xl shadow-2xl p-2.5 z-50 flex flex-col gap-1.5 text-xs animate-in fade-in zoom-in-95 duration-150">
          {keyConfigured && !isEditing ? (
            <>
              <div className="flex items-center gap-2.5 px-2 pt-1 pb-2 border-b border-white/10">
                <div className="w-9 h-9 rounded-full bg-white/6 border border-white/10 text-zinc-200 flex items-center justify-center shrink-0">
                  <Key className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-heading font-semibold text-zinc-100 truncate">
                    TMDB API key
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] font-sans text-zinc-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                    <span>{isSession ? 'Active · Until tab closes' : 'Active · Saved'}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close TMDB API Settings"
                  className="text-zinc-400 hover:text-zinc-200 cursor-pointer p-1 rounded-lg hover:bg-white/5 self-start transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex flex-col gap-0.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => setIsEditing(true)}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-sans font-medium text-zinc-200 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
                >
                  <span>Change key</span>
                  <Pencil className="w-3.5 h-3.5 text-zinc-400" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTMDBKey('');
                    onKeyChanged('');
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-sans text-zinc-400 hover:text-red-400 hover:bg-red-500/8 transition-colors cursor-pointer"
                >
                  <span>Clear key</span>
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          ) : (
            <div className="p-1 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-heading text-zinc-100 font-semibold">
                  {keyConfigured ? 'Update TMDB key' : 'TMDB API key'}
                </span>
                <div className="flex items-center gap-2">
                  <a
                    href="https://www.themoviedb.org/settings/api"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 text-[11px] font-sans text-zinc-400 hover:text-zinc-100 transition-colors"
                  >
                    <span>Get a key</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </a>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close TMDB API Settings"
                    className="text-zinc-400 hover:text-zinc-200 cursor-pointer p-1 rounded-lg hover:bg-white/5 transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <TMDBKeySetupForm
                key={keyConfigured ? 'edit' : 'new'}
                initialKey={getTMDBKey()}
                initialSessionOnly={isSessionOnlyTMDBKey()}
                showSavedNotice
                onBack={keyConfigured ? () => setIsEditing(false) : undefined}
                onSaved={(sanitizedKey) => {
                  onKeyChanged(sanitizedKey);
                  setTimeout(() => {
                    setIsEditing(false);
                    onClose();
                  }, 550);
                }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
