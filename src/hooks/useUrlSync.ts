import { useEffect } from 'react';
import type { GraphFilterOptions, ViewMode } from '../types/anime';
import type { SuiteMode } from '../types/media';

export function getViewModeKey(mode: SuiteMode): string {
  return `paaru_view_mode_${mode}`;
}

export function getSavedViewMode(mode: SuiteMode, allowUrlOverride = false): ViewMode {
  if (allowUrlOverride) {
    const params = new URLSearchParams(window.location.search);
    const viewParam = params.get('view');
    if (viewParam === 'compact' || viewParam === 'detailed') {
      return viewParam;
    }
  }
  try {
    const saved = localStorage.getItem(getViewModeKey(mode));
    if (saved === 'compact' || saved === 'detailed') {
      return saved as ViewMode;
    }
  } catch {
    // Ignore storage errors
  }
  return mode === 'anime' ? 'detailed' : 'compact';
}

export function readInitialFilters(): GraphFilterOptions {
  const params = new URLSearchParams(window.location.search);
  return {
    mainStoryOnly: params.get('main') === '1',
    hideSpinOffs: params.get('spinoffs') === '0',
    unwatchedOnly: params.get('unwatched') === '1',
    hideSpecials: params.get('specials') === '0',
    releasedOnly: params.get('released') === '1',
    orderMode: params.get('order') === 'chronological' ? 'chronological' : 'release',
  };
}

export function readInitialSuiteMode(): SuiteMode {
  const params = new URLSearchParams(window.location.search);
  const mode = params.get('mode');
  if (mode === 'movies' || mode === 'shows' || mode === 'anime') {
    return mode;
  }
  return 'anime';
}

export function useUrlSync(
  rootMediaId: number | null,
  filters: GraphFilterOptions,
  viewMode: ViewMode,
  suiteMode: SuiteMode
): void {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (rootMediaId) {
      url.searchParams.set('id', rootMediaId.toString());
    } else {
      url.searchParams.delete('id');
    }

    if (filters.mainStoryOnly) url.searchParams.set('main', '1');
    else url.searchParams.delete('main');

    if (filters.hideSpinOffs) url.searchParams.set('spinoffs', '0');
    else url.searchParams.delete('spinoffs');

    if (filters.hideSpecials) url.searchParams.set('specials', '0');
    else url.searchParams.delete('specials');

    if (filters.releasedOnly) url.searchParams.set('released', '1');
    else url.searchParams.delete('released');

    if (filters.unwatchedOnly) url.searchParams.set('unwatched', '1');
    else url.searchParams.delete('unwatched');

    if (filters.orderMode === 'chronological') url.searchParams.set('order', 'chronological');
    else url.searchParams.delete('order');

    const defaultView = suiteMode === 'anime' ? 'detailed' : 'compact';
    if (viewMode !== defaultView) url.searchParams.set('view', viewMode);
    else url.searchParams.delete('view');

    if (suiteMode !== 'anime') url.searchParams.set('mode', suiteMode);
    else url.searchParams.delete('mode');

    window.history.replaceState({}, '', url.toString());
  }, [rootMediaId, filters, viewMode, suiteMode]);
}
