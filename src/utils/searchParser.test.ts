import { describe, it, expect } from 'vitest';
import { parseSearchInput } from './searchParser';

describe('parseSearchInput', () => {
  it('parses AniList, MAL, and TMDB URLs', () => {
    expect(parseSearchInput('https://anilist.co/anime/113415/Jujutsu-Kaisen/')).toEqual({
      type: 'anilist_url',
      id: 113415,
      cleanText: '#113415',
    });

    expect(parseSearchInput('https://myanimelist.net/anime/40748/Jujutsu_Kaisen')).toEqual({
      type: 'mal_url',
      idMal: 40748,
      cleanText: 'MAL #40748',
    });

    expect(parseSearchInput('https://www.themoviedb.org/movie/438631-dune')).toEqual({
      type: 'tmdb_movie_url',
      id: 438631,
      cleanText: '#438631',
    });

    expect(parseSearchInput('https://www.themoviedb.org/tv/1396-breaking-bad')).toEqual({
      type: 'tmdb_tv_url',
      id: 1396,
      cleanText: '#1396',
    });
  });

  it('parses numeric IDs with or without hash', () => {
    expect(parseSearchInput('#21')).toEqual({
      type: 'numeric_id',
      id: 21,
      cleanText: '#21',
    });
    expect(parseSearchInput('1535')).toEqual({
      type: 'numeric_id',
      id: 1535,
      cleanText: '#1535',
    });
  });

  it('extracts explicit and trailing format and year filters', () => {
    expect(parseSearchInput('fate movie')).toEqual({
      type: 'text',
      cleanText: 'fate',
      format_in: ['MOVIE'],
      seasonYear: undefined,
    });

    expect(parseSearchInput('bleach 2022')).toEqual({
      type: 'text',
      cleanText: 'bleach',
      format_in: undefined,
      seasonYear: 2022,
    });

    expect(parseSearchInput('monogatari type:ova year:2012')).toEqual({
      type: 'text',
      cleanText: 'monogatari',
      format_in: ['OVA'],
      seasonYear: 2012,
    });
  });
});
