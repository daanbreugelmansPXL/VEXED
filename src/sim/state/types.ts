export type TileType = 'PATH' | 'BUILD' | 'BLOCKED' | 'CONDUIT';

export interface GridPoint {
  readonly x: number;
  readonly y: number;
}

export interface MapDefinition {
  readonly id: string;
  readonly name: string;
  readonly cols: number;
  readonly rows: number;
  readonly tiles: readonly (readonly TileType[])[];
  readonly waypoints: readonly GridPoint[];
  readonly pathTiles: readonly GridPoint[];
  readonly spawn: GridPoint;
  readonly exit: GridPoint;
  readonly conduits: readonly GridPoint[];
  readonly blocked: readonly GridPoint[];
  readonly totalPathLength: number;
}

export interface TestWalkerEntity {
  id: string;
  kind: 'TEST_WALKER';
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  speedTilesPerSec: number;
  waypointIndex: number;
  distanceTraveled: number;
  progress: number;
  loopCount: number;
  wrappedThisTick: boolean;
}

export type Entity = TestWalkerEntity;

export interface BoardState {
  boardIndex: number;
  mapId: string;
  cash: number;
  eco: number;
  vex: number;
  hp: number;
  entities: Entity[];
}

export type SimSpeed = 1 | 2;

export interface MatchState {
  seed: number;
  tick: number;
  paused: boolean;
  speed: SimSpeed;
  boards: BoardState[];
}
