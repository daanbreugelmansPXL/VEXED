import type { ChemistryKind } from '../data/chemistry';
import type { HexContractId } from '../data/contracts';
import type { EnemyTypeId } from '../data/enemies';
import type { VexPowerId } from '../data/powers';
import type { TowerTypeId } from '../data/towers';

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

export type SpawnSource = 'WAVE' | 'TITHE' | 'CONTRACT';

export interface ScheduledSpawn {
  spawnTick: number;
  enemyType: EnemyTypeId;
  source: SpawnSource;
  waveNumber: number;
}

export type TargetingMode = 'FIRST' | 'STRONG' | 'CLOSE' | 'LAST';

export interface TowerEntity {
  id: string;
  type: TowerTypeId;
  gx: number;
  gy: number;
  onConduit: boolean;
  targeting: TargetingMode;
  cooldownTicks: number;
  disabledTicks: number;
  overVexTicks: number;
  overheatTicks: number;
  lastFiredTick: number;
  totalInvested: number;
  kills: number;
  totalDamageDealt: number;
  vexTriggers: number;
  pathA: number;
  pathB: number;
  evolved: boolean;
  evoProgress: number;
  shotCount: number;
  focusTargetId: string | null;
  focusStacks: number;
  siphonKillCounter: number;
  evoPulseCooldownTicks: number;
}

export type ProjectileKind = 'SPLASH' | 'PIERCE_LINE';

export interface ProjectileEntity {
  id: string;
  kind: ProjectileKind;
  sourceTowerId: string;
  towerType: TowerTypeId;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  speed: number;
  damage: number;
  forceVexCrit: boolean;
  targetEnemyId: string | null;
  targetX: number;
  targetY: number;
  splashRadius: number;
  spawnsSlagZone: boolean;
  maxPierce: number;
  hitRadius: number;
  pierceRampPerHit: number;
  shieldMultiplier: number;
  hitEnemyIds: string[];
  distanceTraveled: number;
  maxDistance: number;
}

export interface ChemistryLink {
  id: string;
  kind: ChemistryKind;
  towerAId: string;
  towerBId: string;
  hasConduit: boolean;
  lastVexProcTick: number;
}

export type GroundZoneKind = 'SLAG_FIRE' | 'TAR_POOL' | 'RIFT_TRAIL';

export interface GroundZone {
  id: string;
  kind: GroundZoneKind;
  sourceTowerId: string;
  x: number;
  y: number;
  radius: number;
  remainingSec: number;
  dps: number;
  slowFactor: number;
}

export interface ActiveHexContract {
  id: HexContractId;
  remainingTicks: number;
  totalTicks: number;
  leaksTaken: number;
}

export interface RunStats {
  totalKills: number;
  vexedKills: number;
  maxEcoReached: number;
  chemistryProcs: number;
  contractsCompleted: number;
  contractsFullCleared: number;
  evolutionsUnlocked: number;
  powersUsed: number;
  totalDamageDealt: number;
  runDurationTicks: number;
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
  revealedByTrueSight: boolean;
  permanentlyUncloaked: boolean;
  enraged: boolean;
  marks: Partial<Record<TowerTypeId, number>>;
  vexedRemainingSec: number;
  vexCascadeDepth: number;
  stunRemainingSec: number;
  shackleRemainingSec: number;
  scorchRemainingSec: number;
  scorchDps: number;
  scorchSourceTowerId: string | null;
  scorchCanVexCrit: boolean;
  hellfireRemainingSec: number;
  hellfireDps: number;
  hellfireSourceTowerId: string | null;
  drenchedRemainingSec: number;
  drenchedSlowFactor: number;
  drenchedDamageAmp: number;
  drenchedBonusCash: number;
  drenchedVexSpreadBonus: number;
  armorShredRemainingSec: number;
  armorShredAmount: number;
  revealedCritAmp: number;
  ruptureRemainingSec: number;
  ruptureBaseDps: number;
  ruptureDoubleOnFast: boolean;
  ruptureSourceTowerId: string | null;
  riftDynamoMarked: boolean;
  slowedByTowerIds: string[];
  uncloakedByTowerIds: string[];
  inTarPool: boolean;
  timeSinceDamaged: number;
  lastDamagedTick: number;
  triggeredThresholds: number[];
}

export interface MatchOptions {
  allowedTowers?: readonly TowerTypeId[];
  enableContracts?: boolean;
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
  towers: TowerEntity[];
  projectiles: ProjectileEntity[];
  zones: GroundZone[];
  chemistryLinks: ChemistryLink[];
  powerCooldowns: Record<VexPowerId, number>;
  offeredContracts: HexContractId[];
  activeContract: ActiveHexContract | null;
  spawnQueue: ScheduledSpawn[];
  allowedTowers: TowerTypeId[] | null;
  enableContracts: boolean;
  stats: RunStats;
}

export type SimSpeed = 1 | 2;

export interface MatchState {
  seed: number;
  tick: number;
  paused: boolean;
  speed: SimSpeed;
  boards: BoardState[];
}
