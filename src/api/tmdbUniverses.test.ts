import { describe, it, expect } from 'vitest';
import { findUniverseForTitle, matchesExpectedTitle } from './tmdbUniverses';

describe('tmdbUniverses', () => {
  it('does not falsely match generic short titles like Avatar or Batman', () => {
    expect(findUniverseForTitle('Avatar')).toBeNull();
    expect(findUniverseForTitle('Batman')).toBeNull();
    expect(findUniverseForTitle('The Boys')).not.toBeNull();
    expect(findUniverseForTitle('Boys')).toBeNull();
    expect(findUniverseForTitle('Rings')).toBeNull();
  });

  it('matches actual universe titles accurately', () => {
    expect(findUniverseForTitle('Avatar: The Last Airbender')?.name).toBe(
      'Avatar: The Last Airbender Universe'
    );
    expect(findUniverseForTitle('The Legend of Korra')?.name).toBe(
      'Avatar: The Last Airbender Universe'
    );
    expect(findUniverseForTitle('Better Call Saul')?.name).toBe('Breaking Bad Universe');
    expect(findUniverseForTitle('The Batman')?.name).toBe('The Batman Universe');
    expect(findUniverseForTitle('House of the Dragon')?.name).toBe('Game of Thrones Universe');
  });

  it('normalizes articles and punctuation when matching expected titles', () => {
    expect(matchesExpectedTitle('The Hobbit: An Unexpected Journey', 'Hobbit: An Unexpected Journey')).toBe(true);
    expect(matchesExpectedTitle('Dune', 'Dune: Part Two')).toBe(true);
    expect(matchesExpectedTitle('Interstellar', 'Dune')).toBe(false);
  });
});
