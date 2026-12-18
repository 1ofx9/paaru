import { describe, it, expect } from 'vitest';
import { buildDagreLayout } from './layout';
import type { AnimeNodeData, GraphFilterOptions } from '../types/anime';
import type { RawEdge } from '../api/crawler';

function makeNode(key: string, id: number, year: number, format = 'TV'): AnimeNodeData {
  return {
    id,
    nodeKey: key,
    title: { english: `Title ${key}`, romaji: `Title ${key}` },
    format,
    seasonYear: year,
    watchStatus: 'UNWATCHED',
  };
}

const DEFAULT_FILTERS: GraphFilterOptions = {
  mainStoryOnly: false,
  hideSpinOffs: false,
  unwatchedOnly: false,
  orderMode: 'chronological',
};

describe('buildDagreLayout', () => {
  it('lays out distinct movie and TV nodes with composite keys without collision', () => {
    const mediaMap = new Map<string, AnimeNodeData>([
      ['tmdb_movie:100', makeNode('tmdb_movie:100', 100, 2020, 'MOVIE')],
      ['tmdb_tv:100', makeNode('tmdb_tv:100', 100, 2022, 'TV')],
    ]);
    const edges: RawEdge[] = [
      { source: 'tmdb_movie:100', target: 'tmdb_tv:100', type: 'SEQUEL' },
    ];

    const layout = buildDagreLayout(mediaMap, edges, DEFAULT_FILTERS, 'detailed', 'movies', 'tmdb_movie:100');
    expect(layout.nodes).toHaveLength(2);
    expect(layout.edges).toHaveLength(1);
    expect(layout.nodes[0].position.x).toBeLessThan(layout.nodes[1].position.x);
  });

  it('performs transitive reduction within tiers without letting side stories delete canon edges', () => {
    const mediaMap = new Map<string, AnimeNodeData>([
      ['anilist:1', makeNode('anilist:1', 1, 2020)],
      ['anilist:2', makeNode('anilist:2', 2, 2021)],
      ['anilist:3', makeNode('anilist:3', 3, 2022)],
    ]);
    const edges: RawEdge[] = [
      { source: 'anilist:1', target: 'anilist:2', type: 'SIDE_STORY' },
      { source: 'anilist:2', target: 'anilist:3', type: 'SIDE_STORY' },
      { source: 'anilist:1', target: 'anilist:3', type: 'SEQUEL' },
    ];

    const layout = buildDagreLayout(mediaMap, edges, DEFAULT_FILTERS, 'detailed', 'anime', 'anilist:1');
    const canonEdge = layout.edges.find((e) => e.source === 'anilist:1' && e.target === 'anilist:3');
    expect(canonEdge).toBeDefined();
    expect(canonEdge?.data?.label).toBe('Sequel');
  });

  it('places prequels on the left in chronological mode and flips direction in release mode', () => {
    const mediaMap = new Map<string, AnimeNodeData>([
      ['tmdb_tv:1', makeNode('tmdb_tv:1', 1, 2008)],
      ['tmdb_tv:2', makeNode('tmdb_tv:2', 2, 2015)],
    ]);
    // Breaking Bad (2008) has prequel Better Call Saul (2015)
    const edges: RawEdge[] = [
      { source: 'tmdb_tv:2', target: 'tmdb_tv:1', type: 'PREQUEL' },
    ];

    const chrono = buildDagreLayout(
      mediaMap,
      edges,
      { ...DEFAULT_FILTERS, orderMode: 'chronological' },
      'detailed',
      'shows',
      'tmdb_tv:1'
    );
    const saulChrono = chrono.nodes.find((n) => n.id === 'tmdb_tv:2')!;
    const bbChrono = chrono.nodes.find((n) => n.id === 'tmdb_tv:1')!;
    expect(saulChrono.position.x).toBeLessThan(bbChrono.position.x);
    expect(chrono.edges[0].data?.label).toBe('Prequel');

    const release = buildDagreLayout(
      mediaMap,
      edges,
      { ...DEFAULT_FILTERS, orderMode: 'release' },
      'detailed',
      'shows',
      'tmdb_tv:1'
    );
    const saulRelease = release.nodes.find((n) => n.id === 'tmdb_tv:2')!;
    const bbRelease = release.nodes.find((n) => n.id === 'tmdb_tv:1')!;
    expect(bbRelease.position.x).toBeLessThan(saulRelease.position.x);
    expect(release.edges[0].data?.label).toBe('Prequel');
  });

  it('keeps direct side stories aligned in one column instead of pushing them across future ranks', () => {
    const mediaMap = new Map<string, AnimeNodeData>([
      ['anilist:1', makeNode('anilist:1', 1, 2020)],
      ['anilist:2', makeNode('anilist:2', 2, 2020, 'OVA')],
      ['anilist:3', makeNode('anilist:3', 3, 2020, 'OVA')],
      ['anilist:4', makeNode('anilist:4', 4, 2020, 'OVA')],
      ['anilist:5', makeNode('anilist:5', 5, 2020, 'OVA')],
      ['anilist:6', makeNode('anilist:6', 6, 2020, 'OVA')],
    ]);
    const edges: RawEdge[] = [
      { source: 'anilist:1', target: 'anilist:2', type: 'SIDE_STORY' },
      { source: 'anilist:1', target: 'anilist:3', type: 'SIDE_STORY' },
      { source: 'anilist:1', target: 'anilist:4', type: 'SIDE_STORY' },
      { source: 'anilist:1', target: 'anilist:5', type: 'SIDE_STORY' },
      { source: 'anilist:1', target: 'anilist:6', type: 'SIDE_STORY' },
    ];

    const layout = buildDagreLayout(mediaMap, edges, DEFAULT_FILTERS, 'detailed', 'anime', 'anilist:1');
    const ovaXs = new Set(
      layout.nodes.filter((n) => n.id !== 'anilist:1').map((n) => n.position.x)
    );
    expect(ovaXs.size).toBe(1);
  });

  it('applies dark edge stroke colors in Dagre layout', () => {
    const mediaMap = new Map<string, AnimeNodeData>([
      ['anilist:1', makeNode('anilist:1', 1, 2020)],
      ['anilist:2', makeNode('anilist:2', 2, 2021)],
    ]);
    const edges: RawEdge[] = [{ source: 'anilist:1', target: 'anilist:2', type: 'SEQUEL' }];

    const base = buildDagreLayout(mediaMap, edges, DEFAULT_FILTERS, 'detailed', 'anime', 'anilist:1');

    expect(base.edges[0].style?.stroke).toBe('#c4b5fd');
  });

  it('packs dense non-canon leaf clusters into a balanced multi-column grid', () => {
    const mediaMap = new Map<string, AnimeNodeData>([
      ['anilist:1', makeNode('anilist:1', 1, 1999, 'TV')],
    ]);
    const edges: RawEdge[] = [];
    for (let i = 2; i <= 17; i++) {
      const key = `anilist:${i}`;
      mediaMap.set(key, makeNode(key, i, 2000 + i, 'MOVIE'));
      edges.push({ source: 'anilist:1', target: key, type: 'SIDE_STORY' });
    }

    const layout = buildDagreLayout(mediaMap, edges, DEFAULT_FILTERS, 'detailed', 'anime', 'anilist:1');
    const leafXs = new Set(
      layout.nodes.filter((n) => n.id !== 'anilist:1').map((n) => n.position.x)
    );
    const leafYs = new Set(
      layout.nodes.filter((n) => n.id !== 'anilist:1').map((n) => n.position.y)
    );

    expect(leafXs.size).toBeGreaterThanOrEqual(3);
    expect(leafYs.size).toBeLessThanOrEqual(6);
    expect(layout.edges.every((e) => e.data?.routeType === 'grid-branch')).toBe(true);
  });

  it('keeps medium 12-entry sequel chains in one continuous flow and only wraps extreme 18+ chains', () => {
    const mediumMap = new Map<string, AnimeNodeData>();
    const mediumEdges: RawEdge[] = [];
    for (let i = 1; i <= 12; i++) {
      const key = `anilist:${i}`;
      mediumMap.set(key, makeNode(key, i, 2010 + i, 'TV'));
      if (i > 1) {
        mediumEdges.push({ source: `anilist:${i - 1}`, target: key, type: 'SEQUEL' });
      }
    }
    const mediumLayout = buildDagreLayout(mediumMap, mediumEdges, DEFAULT_FILTERS, 'detailed', 'anime', 'anilist:1');
    expect(new Set(mediumLayout.nodes.map((n) => n.position.y)).size).toBe(1);

    const longMap = new Map<string, AnimeNodeData>();
    const longEdges: RawEdge[] = [];
    for (let i = 1; i <= 19; i++) {
      const key = `anilist:${i}`;
      longMap.set(key, makeNode(key, i, 2005 + i, 'TV'));
      if (i > 1) {
        longEdges.push({ source: `anilist:${i - 1}`, target: key, type: 'SEQUEL' });
      }
    }
    const longLayout = buildDagreLayout(longMap, longEdges, DEFAULT_FILTERS, 'detailed', 'anime', 'anilist:1');
    const wrapEdges = longLayout.edges.filter((e) => e.data?.routeType === 'band-wrap');
    expect(new Set(longLayout.nodes.map((n) => n.position.y)).size).toBe(3);
    expect(wrapEdges).toHaveLength(2);
  });

  it('stacks shared-canon ALTERNATIVE siblings vertically so no skip-rank arches are needed', () => {
    const mediaMap = new Map<string, AnimeNodeData>([
      ['anilist:1', makeNode('anilist:1', 1, 2019, 'TV')],
      ['anilist:2', makeNode('anilist:2', 2, 2020, 'MOVIE')],
      ['anilist:3', makeNode('anilist:3', 3, 2021, 'TV')],
      ['anilist:4', makeNode('anilist:4', 4, 2021, 'TV')],
    ]);
    const edges: RawEdge[] = [
      { source: 'anilist:1', target: 'anilist:2', type: 'SEQUEL' },
      { source: 'anilist:2', target: 'anilist:3', type: 'ALTERNATIVE' },
      { source: 'anilist:1', target: 'anilist:3', type: 'SEQUEL' },
      { source: 'anilist:2', target: 'anilist:4', type: 'SEQUEL' },
      { source: 'anilist:3', target: 'anilist:4', type: 'SEQUEL' },
    ];

    const layout = buildDagreLayout(mediaMap, edges, DEFAULT_FILTERS, 'detailed', 'anime', 'anilist:1');
    const movie = layout.nodes.find((n) => n.id === 'anilist:2')!;
    const tv = layout.nodes.find((n) => n.id === 'anilist:3')!;
    const finalArc = layout.nodes.find((n) => n.id === 'anilist:4')!;

    expect(movie.position.x).toBe(tv.position.x);
    expect(movie.position.y).not.toBe(tv.position.y);
    expect(finalArc.position.x).toBeGreaterThan(movie.position.x);
    const altEdge = layout.edges.find((e) => e.data?.label === 'Alternative');
    expect(altEdge?.data?.routeType).toBe('same-column');
    expect(
      (altEdge?.sourceHandle === 'bottom-source' && altEdge?.targetHandle === 'top-target') ||
      (altEdge?.sourceHandle === 'top-source' && altEdge?.targetHandle === 'bottom-target')
    ).toBe(true);
    expect(layout.edges.every((e) => e.data?.routeType === 'default' || e.data?.routeType === 'same-column')).toBe(true);
  });

  it('routes skip-column side-story edges through open interior space without arcing over unrelated top cards', () => {
    const mediaMap = new Map<string, AnimeNodeData>([
      ['anilist:1', makeNode('anilist:1', 1, 2023, 'TV')],
      ['anilist:2', makeNode('anilist:2', 2, 2023, 'ONA')],
      ['anilist:3', makeNode('anilist:3', 3, 2026, 'TV')],
      ['anilist:4', makeNode('anilist:4', 4, 2025, 'ONA')],
      ['anilist:5', makeNode('anilist:5', 5, 2027, 'TV')],
      ['anilist:6', makeNode('anilist:6', 6, 2026, 'ONA')],
    ]);
    const edges: RawEdge[] = [
      { source: 'anilist:1', target: 'anilist:2', type: 'SIDE_STORY' },
      { source: 'anilist:1', target: 'anilist:3', type: 'SEQUEL' },
      { source: 'anilist:2', target: 'anilist:4', type: 'SEQUEL' },
      { source: 'anilist:3', target: 'anilist:5', type: 'SEQUEL' },
      { source: 'anilist:3', target: 'anilist:6', type: 'SIDE_STORY' },
    ];

    const layout = buildDagreLayout(mediaMap, edges, DEFAULT_FILTERS, 'detailed', 'anime', 'anilist:1');
    const topMidNode = layout.nodes.find((n) => n.id === 'anilist:4')!;
    const skipEdge = layout.edges.find((e) => e.source === 'anilist:3' && e.target === 'anilist:6')!;

    if (skipEdge.data?.routeType === 'curve-clear') {
      expect(skipEdge.data.gutterY as number).toBeGreaterThan(topMidNode.position.y);
    } else {
      expect(skipEdge.data?.routeType).toBe('default');
    }
  });
});
