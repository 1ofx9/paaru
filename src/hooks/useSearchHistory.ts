import { useState, useEffect, useCallback } from 'react';
import type { SearchHistoryItem } from '../types/anime';
import type { SuiteMode } from '../types/media';

const getRecentsKey = (mode: SuiteMode) => `paaru_recents_${mode}`;
const getFavoritesKey = (mode: SuiteMode) => `paaru_favorites_${mode}`;

function readStoredList(key: string): SearchHistoryItem[] {
  try {
    const saved = localStorage.getItem(key);
    return saved ? (JSON.parse(saved) as SearchHistoryItem[]) : [];
  } catch {
    return [];
  }
}

function writeStoredList(key: string, list: SearchHistoryItem[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

export function useSearchHistory(suiteMode: SuiteMode) {
  const [recents, setRecents] = useState<SearchHistoryItem[]>(() =>
    readStoredList(getRecentsKey(suiteMode))
  );
  const [favorites, setFavorites] = useState<SearchHistoryItem[]>(() =>
    readStoredList(getFavoritesKey(suiteMode))
  );

  useEffect(() => {
    setRecents(readStoredList(getRecentsKey(suiteMode)));
    setFavorites(readStoredList(getFavoritesKey(suiteMode)));
  }, [suiteMode]);

  const addToRecents = useCallback(
    (item: SearchHistoryItem) => {
      const targetMode = item.mode || suiteMode;
      const entry: SearchHistoryItem = { ...item, mode: targetMode };
      setRecents((prev) => {
        const updated = [entry, ...prev.filter((r) => r.id !== item.id)].slice(0, 6);
        writeStoredList(getRecentsKey(targetMode), updated);
        return updated;
      });
    },
    [suiteMode]
  );

  const removeRecent = useCallback(
    (id: number) => {
      setRecents((prev) => {
        const updated = prev.filter((r) => r.id !== id);
        writeStoredList(getRecentsKey(suiteMode), updated);
        return updated;
      });
    },
    [suiteMode]
  );

  const clearAllRecents = useCallback(() => {
    setRecents([]);
    writeStoredList(getRecentsKey(suiteMode), []);
  }, [suiteMode]);

  const toggleFavorite = useCallback(
    (item: SearchHistoryItem) => {
      const entry: SearchHistoryItem = { ...item, mode: item.mode || suiteMode };
      setFavorites((prev) => {
        const exists = prev.some((f) => f.id === entry.id);
        const updated = exists
          ? prev.filter((f) => f.id !== entry.id)
          : [entry, ...prev].slice(0, 12);
        writeStoredList(getFavoritesKey(suiteMode), updated);
        return updated;
      });
    },
    [suiteMode]
  );

  return {
    recents,
    favorites,
    addToRecents,
    removeRecent,
    clearAllRecents,
    toggleFavorite,
  };
}
