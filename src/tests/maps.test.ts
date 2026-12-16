import { describe, expect, it } from 'vitest';
import {
  ARENA_COLS,
  ARENA_ROWS,
  DEFAULT_MAP,
  getTileType,
  isInBounds,
} from '../sim/data/maps';

describe('Map integrity (12x8 S-loop arena)', () => {
  it('has exact 12x8 grid dimensions', () => {
    expect(ARENA_COLS).toBe(12);
    expect(ARENA_ROWS).toBe(8);
    expect(DEFAULT_MAP.cols).toBe(12);
    expect(DEFAULT_MAP.rows).toBe(8);
    expect(DEFAULT_MAP.tiles.length).toBe(8);
    for (const row of DEFAULT_MAP.tiles) {
      expect(row.length).toBe(12);
    }
  });

  it('contains exact 26 contiguous PATH tiles from Spawn (0,1) to Exit (11,5) with no duplicates', () => {
    expect(DEFAULT_MAP.spawn).toEqual({ x: 0, y: 1 });
    expect(DEFAULT_MAP.exit).toEqual({ x: 11, y: 5 });
    expect(DEFAULT_MAP.pathTiles.length).toBe(26);
    expect(DEFAULT_MAP.totalPathLength).toBe(25);
    expect(DEFAULT_MAP.pathTiles[0]).toEqual({ x: 0, y: 1 });
    expect(DEFAULT_MAP.pathTiles[25]).toEqual({ x: 11, y: 5 });

    const seen = new Set<string>();
    for (let i = 0; i < DEFAULT_MAP.pathTiles.length; i += 1) {
      const tile = DEFAULT_MAP.pathTiles[i]!;
      expect(isInBounds(DEFAULT_MAP, tile.x, tile.y)).toBe(true);
      expect(getTileType(DEFAULT_MAP, tile.x, tile.y)).toBe('PATH');

      const key = `${tile.x},${tile.y}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);

      if (i > 0) {
        const prev = DEFAULT_MAP.pathTiles[i - 1]!;
        const manhattan = Math.abs(tile.x - prev.x) + Math.abs(tile.y - prev.y);
        expect(manhattan).toBe(1);
      }
    }
  });

  it('places 2 CONDUIT tiles, 4 BLOCKED corners, and 64 BUILD tiles with zero overlap', () => {
    const counts = { PATH: 0, CONDUIT: 0, BLOCKED: 0, BUILD: 0 };

    for (let y = 0; y < DEFAULT_MAP.rows; y += 1) {
      for (let x = 0; x < DEFAULT_MAP.cols; x += 1) {
        const type = getTileType(DEFAULT_MAP, x, y);
        counts[type] += 1;
      }
    }

    expect(counts.PATH).toBe(26);
    expect(counts.CONDUIT).toBe(2);
    expect(counts.BLOCKED).toBe(4);
    expect(counts.BUILD).toBe(64);
    expect(counts.PATH + counts.CONDUIT + counts.BLOCKED + counts.BUILD).toBe(96);

    expect(getTileType(DEFAULT_MAP, 5, 2)).toBe('CONDUIT');
    expect(getTileType(DEFAULT_MAP, 6, 4)).toBe('CONDUIT');

    expect(getTileType(DEFAULT_MAP, 0, 0)).toBe('BLOCKED');
    expect(getTileType(DEFAULT_MAP, 11, 0)).toBe('BLOCKED');
    expect(getTileType(DEFAULT_MAP, 0, 7)).toBe('BLOCKED');
    expect(getTileType(DEFAULT_MAP, 11, 7)).toBe('BLOCKED');
  });
});
