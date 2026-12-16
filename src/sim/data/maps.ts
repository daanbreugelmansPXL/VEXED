import type { GridPoint, MapDefinition, TileType } from '../state/types';

export const ARENA_COLS = 12;
export const ARENA_ROWS = 8;
export const DEFAULT_MAP_ID = 'crucible-s-loop';

const S_LOOP_WAYPOINTS: readonly GridPoint[] = [
  { x: 0, y: 1 },
  { x: 8, y: 1 },
  { x: 8, y: 3 },
  { x: 3, y: 3 },
  { x: 3, y: 5 },
  { x: 11, y: 5 },
];

const CONDUIT_TILES: readonly GridPoint[] = [
  { x: 5, y: 2 },
  { x: 6, y: 4 },
];

const BLOCKED_TILES: readonly GridPoint[] = [
  { x: 0, y: 0 },
  { x: 11, y: 0 },
  { x: 0, y: 7 },
  { x: 11, y: 7 },
];

function rasterizeWaypoints(waypoints: readonly GridPoint[]): GridPoint[] {
  if (waypoints.length === 0) return [];
  const first = waypoints[0]!;
  const result: GridPoint[] = [{ x: first.x, y: first.y }];

  for (let i = 1; i < waypoints.length; i += 1) {
    const prev = waypoints[i - 1]!;
    const next = waypoints[i]!;
    const dx = Math.sign(next.x - prev.x);
    const dy = Math.sign(next.y - prev.y);

    let cx = prev.x;
    let cy = prev.y;
    while (cx !== next.x || cy !== next.y) {
      cx += dx;
      cy += dy;
      result.push({ x: cx, y: cy });
    }
  }

  return result;
}

function computeTotalPathLength(waypoints: readonly GridPoint[]): number {
  let total = 0;
  for (let i = 1; i < waypoints.length; i += 1) {
    const a = waypoints[i - 1]!;
    const b = waypoints[i]!;
    total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return total;
}

function createMapDefinition(): MapDefinition {
  const tiles: TileType[][] = Array.from({ length: ARENA_ROWS }, () =>
    Array.from({ length: ARENA_COLS }, (): TileType => 'BUILD'),
  );

  const pathTiles = rasterizeWaypoints(S_LOOP_WAYPOINTS);
  for (const pt of pathTiles) {
    tiles[pt.y]![pt.x] = 'PATH';
  }

  for (const conduit of CONDUIT_TILES) {
    tiles[conduit.y]![conduit.x] = 'CONDUIT';
  }

  for (const blocked of BLOCKED_TILES) {
    tiles[blocked.y]![blocked.x] = 'BLOCKED';
  }

  return {
    id: DEFAULT_MAP_ID,
    name: 'Crucible S-Loop',
    cols: ARENA_COLS,
    rows: ARENA_ROWS,
    tiles,
    waypoints: S_LOOP_WAYPOINTS,
    pathTiles,
    spawn: S_LOOP_WAYPOINTS[0]!,
    exit: S_LOOP_WAYPOINTS[S_LOOP_WAYPOINTS.length - 1]!,
    conduits: CONDUIT_TILES,
    blocked: BLOCKED_TILES,
    totalPathLength: computeTotalPathLength(S_LOOP_WAYPOINTS),
  };
}

export const DEFAULT_MAP: MapDefinition = createMapDefinition();

export const MAPS: Readonly<Record<string, MapDefinition>> = {
  [DEFAULT_MAP.id]: DEFAULT_MAP,
};

export function getMapById(id: string): MapDefinition {
  return MAPS[id] ?? DEFAULT_MAP;
}

export function isInBounds(map: MapDefinition, x: number, y: number): boolean {
  return x >= 0 && x < map.cols && y >= 0 && y < map.rows;
}

export function getTileType(map: MapDefinition, x: number, y: number): TileType {
  if (!isInBounds(map, x, y)) {
    return 'BLOCKED';
  }
  return map.tiles[y]![x]!;
}
