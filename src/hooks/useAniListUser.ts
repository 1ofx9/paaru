import { useState, useEffect, useCallback, useRef } from 'react';
import type { AniListUser, UserMediaListEntry } from '../types/anime';
import { fetchUserWatchList } from '../api/anilist';

const LOCAL_STORAGE_USER_KEY = 'paaru_anilist_user';

export function useAniListUser() {
  const [userName, setUserNameState] = useState<string>(() => {
    try {
      return localStorage.getItem(LOCAL_STORAGE_USER_KEY) || '';
    } catch {
      return '';
    }
  });

  const [user, setUser] = useState<AniListUser | null>(null);
  const [userEntries, setUserEntries] = useState<Map<number, UserMediaListEntry> | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const syncUser = useCallback(async (name: string, force = false): Promise<boolean> => {
    const cleanName = name.trim();
    if (!cleanName) {
      setUser(null);
      setUserEntries(null);
      setError(null);
      return false;
    }

    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    setError(null);

    try {
      const res = await fetchUserWatchList(cleanName, force, controller.signal);
      if (controller.signal.aborted) return false;
      setUser(res.user);
      setUserEntries(res.entries);
      try {
        localStorage.setItem(LOCAL_STORAGE_USER_KEY, cleanName);
      } catch {
        // Ignore storage errors
      }
      setError(null);
      return true;
    } catch (err: unknown) {
      const errObj = err as { name?: string; message?: string };
      if (errObj?.name === 'AbortError' || controller.signal.aborted) return false;

      console.error('Failed to sync AniList user:', err);
      const rawMsg = (errObj?.message || '').toLowerCase();
      let friendlyMsg = errObj?.message || 'Failed to fetch AniList user';

      if (rawMsg.includes('private') || rawMsg.includes('permission')) {
        friendlyMsg =
          'This AniList list is private. Set your Anime List to Public in AniList Settings → Account to sync.';
      } else if (rawMsg.includes('not found') || rawMsg.includes('404')) {
        friendlyMsg = `No AniList account found with username "${cleanName}". Please check the spelling.`;
      }

      setError(friendlyMsg);
      return false;
    } finally {
      if (abortRef.current === controller) {
        setIsLoading(false);
      }
    }
  }, []);

  const setUserName = useCallback(
    async (name: string): Promise<boolean> => {
      const cleanName = name.trim();
      setUserNameState(cleanName);
      if (cleanName) {
        return await syncUser(cleanName, false);
      } else {
        if (abortRef.current) {
          abortRef.current.abort();
          abortRef.current = null;
        }
        try {
          localStorage.removeItem(LOCAL_STORAGE_USER_KEY);
        } catch {
          // Ignore storage errors
        }
        setUser(null);
        setUserEntries(null);
        setError(null);
        return true;
      }
    },
    [syncUser]
  );

  const clearUserError = useCallback(() => {
    setError(null);
  }, []);

  const refreshUser = useCallback(async () => {
    if (userName) {
      await syncUser(userName, true);
    }
  }, [userName, syncUser]);

  const logout = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    try {
      localStorage.removeItem(LOCAL_STORAGE_USER_KEY);
    } catch {
      // Ignore storage errors
    }
    setUserNameState('');
    setUser(null);
    setUserEntries(null);
    setError(null);
  }, []);

  useEffect(() => {
    if (userName) {
      void syncUser(userName, false);
    }
    return () => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    userName,
    user,
    userEntries,
    isLoadingUser: isLoading,
    userError: error,
    setUserName,
    refreshUser,
    logout,
    clearUserError,
  };
}
