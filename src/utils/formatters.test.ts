import { describe, it, expect } from 'vitest';
import { formatEpisodeCount, formatMediaType, formatSynopsis, safeExternalUrl } from './formatters';

describe('formatters', () => {
  it('formats media types cleanly', () => {
    expect(formatMediaType('TV')).toBe('TV');
    expect(formatMediaType('tv_short')).toBe('TV Short');
    expect(formatMediaType('MOVIE')).toBe('Movie');
    expect(formatMediaType('CUSTOM_TYPE')).toBe('CUSTOM TYPE');
    expect(formatMediaType(null)).toBe('TV');
  });

  it('formats episode counts and statuses', () => {
    expect(formatEpisodeCount(24, 'FINISHED')).toBe('24 EPS');
    expect(formatEpisodeCount(null, 'NOT_YET_RELEASED')).toBe('UPCOMING');
    expect(formatEpisodeCount(0, 'RELEASING')).toBe('AIRING');
    expect(formatEpisodeCount(undefined, undefined)).toBe('TBA');
  });

  it('strips HTML tags and decodes entities in synopses', () => {
    const raw = 'Line 1<br><br/><i>Italic &amp; &quot;quoted&quot;</i> &mdash; end.';
    expect(formatSynopsis(raw)).toBe('Line 1\n\nItalic & "quoted" — end.');
    expect(formatSynopsis('')).toBe('No synopsis available.');
  });

  it('validates external URLs against https and allowed hostnames', () => {
    expect(safeExternalUrl('https://anilist.co/anime/21', ['anilist.co'])).toBe(
      'https://anilist.co/anime/21'
    );
    expect(safeExternalUrl('https://www.themoviedb.org/movie/438631', ['themoviedb.org'])).toBe(
      'https://www.themoviedb.org/movie/438631'
    );
    expect(safeExternalUrl('javascript:alert(1)', ['anilist.co'])).toBeNull();
    expect(safeExternalUrl('http://anilist.co/anime/21', ['anilist.co'])).toBeNull();
    expect(safeExternalUrl('https://evil-anilist.co/anime/21', ['anilist.co'])).toBeNull();
    expect(safeExternalUrl('not-a-url', ['anilist.co'])).toBeNull();
  });
});
