export type TowerTypeId =
  | 'CINDER_SPIRE'
  | 'TAR_CENSER'
  | 'SHARD_RAIL'
  | 'LANTERN_WARD'
  | 'BONE_REAPER'
  | 'HEX_CONDUIT';

export type TowerAttackKind =
  | 'PROJECTILE_SPLASH'
  | 'PIERCE_LINE'
  | 'INSTANT_BEAM'
  | 'MELEE_CLEAVE'
  | 'CHAIN_LIGHTNING';

export type TowerAspect = 'ASH' | 'VOID' | 'BONE' | 'MIRE';

export interface TowerDefinition {
  readonly id: TowerTypeId;
  readonly name: string;
  readonly tag: string;
  readonly aspect: TowerAspect;
  readonly accentHex: string;
  readonly cost: number;
  readonly range: number;
  readonly fireRate: number;
  readonly damage: number;
  readonly kind: TowerAttackKind;
  readonly projectileSpeed?: number;
  readonly splashRadius?: number;
  readonly scorchDps?: number;
  readonly scorchDurationSec?: number;
  readonly slowFactor?: number;
  readonly slowDurationSec?: number;
  readonly pierceCount?: number;
  readonly pierceHitRadius?: number;
  readonly trueSightRadius?: number;
  readonly maxTargets?: number;
  readonly chainTargets?: number;
  readonly chainRange?: number;
  readonly chainFalloff?: number;
}

export const TOWER_ORDER: readonly TowerTypeId[] = [
  'CINDER_SPIRE',
  'TAR_CENSER',
  'SHARD_RAIL',
  'LANTERN_WARD',
  'BONE_REAPER',
  'HEX_CONDUIT',
];

export const TOWER_DEFINITIONS: Readonly<Record<TowerTypeId, TowerDefinition>> = {
  CINDER_SPIRE: {
    id: 'CINDER_SPIRE',
    name: 'Cinder Spire',
    tag: 'BURN',
    aspect: 'ASH',
    accentHex: '#FF9500',
    cost: 130,
    range: 2.8,
    fireRate: 0.9,
    damage: 26,
    kind: 'PROJECTILE_SPLASH',
    projectileSpeed: 9.0,
    splashRadius: 0.7,
    scorchDps: 8,
    scorchDurationSec: 3.0,
  },
  TAR_CENSER: {
    id: 'TAR_CENSER',
    name: 'Tar Censer',
    tag: 'SLOW',
    aspect: 'MIRE',
    accentHex: '#6C757D',
    cost: 110,
    range: 2.4,
    fireRate: 0.75,
    damage: 8,
    kind: 'PROJECTILE_SPLASH',
    projectileSpeed: 7.5,
    splashRadius: 1.1,
    slowFactor: 0.3,
    slowDurationSec: 3.5,
  },
  SHARD_RAIL: {
    id: 'SHARD_RAIL',
    name: 'Shard Rail',
    tag: 'PIERCE',
    aspect: 'BONE',
    accentHex: '#00F5D4',
    cost: 140,
    range: 4.2,
    fireRate: 1.4,
    damage: 18,
    kind: 'PIERCE_LINE',
    projectileSpeed: 16.0,
    pierceCount: 2,
    pierceHitRadius: 0.42,
  },
  LANTERN_WARD: {
    id: 'LANTERN_WARD',
    name: 'Lantern Ward',
    tag: 'TRUE SIGHT',
    aspect: 'VOID',
    accentHex: '#72EFDD',
    cost: 120,
    range: 3.2,
    fireRate: 2.5,
    damage: 7,
    kind: 'INSTANT_BEAM',
    trueSightRadius: 3.2,
  },
  BONE_REAPER: {
    id: 'BONE_REAPER',
    name: 'Bone Reaper',
    tag: 'CLEAVE',
    aspect: 'BONE',
    accentHex: '#FF3B30',
    cost: 135,
    range: 1.7,
    fireRate: 1.1,
    damage: 22,
    kind: 'MELEE_CLEAVE',
    maxTargets: 6,
  },
  HEX_CONDUIT: {
    id: 'HEX_CONDUIT',
    name: 'Hex Conduit',
    tag: 'CHAIN',
    aspect: 'VOID',
    accentHex: '#9D4EDD',
    cost: 155,
    range: 3.0,
    fireRate: 1.0,
    damage: 16,
    kind: 'CHAIN_LIGHTNING',
    chainTargets: 3,
    chainRange: 1.5,
    chainFalloff: 0.15,
  },
};
