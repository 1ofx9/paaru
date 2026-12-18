import { describe, it, expect } from 'vitest';
import { resolveWatchOrder } from './watchOrder';
import type { AniListMedia, UserMediaListEntry } from '../types/anime';
import type { RawEdge } from '../api/crawler';

function makeMedia(id: number, title: string, year: number, format = 'TV'): AniListMedia {
  return {
    id,
    nodeKey: `anilist:${id}`,
    title: { english: title, romaji: title },
    format,
    seasonYear: year,
    episodes: 12,
  };
}

describe('resolveWatchOrder', () => {
  it('omits Next Up when AniList is not connected or outside anime mode', () => {
    const mediaMap = new Map<string, AniListMedia>([
      ['anilist:1', makeMedia(1, 'Zero Prequel', 2011)],
      ['anilist:2', makeMedia(2, 'Main Story', 2006)],
    ]);
    const edges: RawEdge[] = [{ source: 'anilist:1', target: 'anilist:2', type: 'PREQUEL' }];

    const disconnected = resolveWatchOrder(mediaMap, edges, null, 'anime', 'anilist:2');
    expect(disconnected.nextUpIds.size).toBe(0);
    expect(disconnected.enhancedMediaMap.get('anilist:1')?.isNextUp).toBe(false);

    const movieMode = resolveWatchOrder(mediaMap, edges, new Map(), 'movies', 'anilist:2');
    expect(movieMode.nextUpIds.size).toBe(0);
    expect(movieMode.enhancedMediaMap.get('anilist:1')?.isNextUp).toBe(false);
  });

  it('traces back through PREQUEL and SEQUEL edges to find earliest Next Up when AniList is connected', () => {
    const mediaMap = new Map<string, AniListMedia>([
      ['anilist:1', makeMedia(1, 'Zero Prequel', 2011)],
      ['anilist:2', makeMedia(2, 'Main Story', 2006)],
      ['anilist:3', makeMedia(3, 'OVA', 2021, 'OVA')],
    ]);
    const edges: RawEdge[] = [
      { source: 'anilist:1', target: 'anilist:2', type: 'PREQUEL' },
      { source: 'anilist:2', target: 'anilist:3', type: 'SIDE_STORY' },
    ];

    const res = resolveWatchOrder(mediaMap, edges, new Map(), 'anime', 'anilist:2');
    expect(res.nextUpIds.has('anilist:1')).toBe(true);
    expect(res.enhancedMediaMap.get('anilist:1')?.isNextUp).toBe(true);
  });

  it('prefers main SEQUEL Next Up over simultaneous side stories when completed', () => {
    const mediaMap = new Map<string, AniListMedia>([
      ['anilist:1', makeMedia(1, 'Season 1', 2020)],
      ['anilist:2', makeMedia(2, 'Season 2', 2022)],
      ['anilist:3', makeMedia(3, 'OVA 1', 2021, 'OVA')],
    ]);
    const edges: RawEdge[] = [
      { source: 'anilist:1', target: 'anilist:2', type: 'SEQUEL' },
      { source: 'anilist:1', target: 'anilist:3', type: 'SIDE_STORY' },
    ];
    const entries = new Map<number, UserMediaListEntry>([
      [1, { mediaId: 1, status: 'COMPLETED', progress: 12 }],
    ]);

    const res = resolveWatchOrder(mediaMap, edges, entries, 'anime', 'anilist:1');
    expect(res.totalCompleted).toBe(1);
    expect(res.nextUpIds.has('anilist:2')).toBe(true);
    expect(res.nextUpIds.has('anilist:3')).toBe(false);
  });

  it('recognizes REPEATING status as active rather than Next Up', () => {
    const mediaMap = new Map<string, AniListMedia>([
      ['anilist:1', makeMedia(1, 'Season 1', 2020)],
    ]);
    const entries = new Map<number, UserMediaListEntry>([
      [1, { mediaId: 1, status: 'REPEATING', progress: 5 }],
    ]);

    const resWithUser = resolveWatchOrder(mediaMap, [], entries, 'anime', 'anilist:1');
    expect(resWithUser.enhancedMediaMap.get('anilist:1')?.watchStatus).toBe('REPEATING');
    expect(resWithUser.enhancedMediaMap.get('anilist:1')?.isNextUp).toBe(false);
  });
});
