import { describe, it, expect } from 'vitest';
import { createUniverseMatcher, shouldFollowAnimeRelation } from './crawler';

describe('crawler relation filtering', () => {
  it('preserves SEQUEL, PREQUEL, and SIDE_STORY links even when titles share no words', () => {
    const { extractTokens, belongsToUniverse } = createUniverseMatcher();
    extractTokens({ english: 'Bakemonogatari', romaji: 'Bakemonogatari' });

    expect(
      shouldFollowAnimeRelation({
        relType: 'PREQUEL',
        isRootNode: true,
        isSourceCrossover: false,
        targetTitle: { english: 'Kizumonogatari Part 1: Tekketsu', romaji: 'Kizumonogatari I: Tekketsu-hen' },
        belongsToUniverse,
      })
    ).toBe(true);

    expect(
      shouldFollowAnimeRelation({
        relType: 'SEQUEL',
        isRootNode: false,
        isSourceCrossover: false,
        targetTitle: { english: 'Nisemonogatari', romaji: 'Nisemonogatari' },
        belongsToUniverse,
      })
    ).toBe(true);
  });

  it('blocks crossover leaks via PARENT on non-root and crossover nodes', () => {
    const { extractTokens, belongsToUniverse } = createUniverseMatcher();
    extractTokens({ english: 'Overlord', romaji: 'Overlord' });

    expect(
      shouldFollowAnimeRelation({
        relType: 'PARENT',
        isRootNode: false,
        isSourceCrossover: false,
        targetTitle: { english: 'Re:Zero', romaji: 'Re:Zero' },
        belongsToUniverse,
      })
    ).toBe(false);

    expect(
      shouldFollowAnimeRelation({
        relType: 'SPIN_OFF',
        isRootNode: false,
        isSourceCrossover: true,
        targetTitle: { english: 'Overlord: Ple Ple Pleiades' },
        belongsToUniverse,
      })
    ).toBe(false);
  });
});
