import type { EnemyTypeId } from '../data/enemies';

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

export type BoardStatus = 'PREP' | 'PLAYING' | 'VICTORY' | 'DEFEAT';

export type SpawnSource = 'WAVE' | 'TITHE';

export interface ScheduledSpawn {
  spawnTick: number;
  enemyType: EnemyTypeId;
  source: SpawnSource;
  waveNumber: number;
}

export interface EnemyEntity {
  id: string;
  type: EnemyTypeId;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  distanceTraveled: number;
  progress: number;
  waypointIndex: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  armor: number;
  baseSpeed: number;
  bounty: number;
  killVexBonus: number;
  leakDamage: number;
  isBoss: boolean;
  cloaked: boolean;
  enraged: boolean;
  timeSinceDamaged: number;
  lastDamagedTick: number;
  triggeredThresholds: number[];
}

export interface BoardState {
  boardIndex: number;
  mapId: string;
  status: BoardStatus;
  currentWave: number;
  maxWaves: number;
  waveTimerTicks: number;
  ecoTimerTicks: number;
  titheCooldownTicks: number;
  cash: number;
  eco: number;
  vex: number;
  maxVex: number;
  hp: number;
  maxHp: number;
  nextEntitySeq: number;
  enemies: EnemyEntity[];
  spawnQueue: ScheduledSpawn[];
}

export type SimSpeed = 1 | 2;

export interface MatchState {
  seed: number;
  tick: number;
  paused: boolean;
  speed: SimSpeed;
  boards: BoardState[];
}
