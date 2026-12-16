export type EnemyTypeId =
  | 'ASH_SKITTER'
  | 'IRON_HUSK'
  | 'AEGIS_WRAITH'
  | 'VEIL_STALKER'
  | 'CINDER_BRUTE'
  | 'TITHE_WISP'
  | 'GILDED_HUSK'
  | 'VEXED_WARDEN';

export type EnemyRoleTag =
  | 'SWARM'
  | 'ARMORED'
  | 'SHIELD'
  | 'CLOAK'
  | 'BRUTE'
  | 'TITHE'
  | 'MINI-BOSS'
  | 'BOSS';

export interface EnemyDefinition {
  readonly id: EnemyTypeId;
  readonly name: string;
  readonly roleTag: EnemyRoleTag;
  readonly baseHp: number;
  readonly baseShield: number;
  readonly shieldRegenPerSec: number;
  readonly shieldRegenDelaySec: number;
  readonly armor: number;
  readonly baseSpeed: number;
  readonly baseBounty: number;
  readonly killVexBonus: number;
  readonly leakDamage: number;
  readonly colorHex: string;
  readonly startsCloaked: boolean;
  readonly enrageHpThreshold: number;
  readonly enrageSpeedMultiplier: number;
  readonly isBoss: boolean;
  readonly bossSpawnThresholds: readonly number[];
}

export const ENEMY_DEFINITIONS: Readonly<Record<EnemyTypeId, EnemyDefinition>> = {
  ASH_SKITTER: {
    id: 'ASH_SKITTER',
    name: 'Ash Skitter',
    roleTag: 'SWARM',
    baseHp: 28,
    baseShield: 0,
    shieldRegenPerSec: 0,
    shieldRegenDelaySec: 0,
    armor: 0,
    baseSpeed: 1.95,
    baseBounty: 4,
    killVexBonus: 0,
    leakDamage: 1,
    colorHex: '#FF9500',
    startsCloaked: false,
    enrageHpThreshold: 0,
    enrageSpeedMultiplier: 1,
    isBoss: false,
    bossSpawnThresholds: [],
  },
  IRON_HUSK: {
    id: 'IRON_HUSK',
    name: 'Iron Husk',
    roleTag: 'ARMORED',
    baseHp: 110,
    baseShield: 0,
    shieldRegenPerSec: 0,
    shieldRegenDelaySec: 0,
    armor: 0.5,
    baseSpeed: 0.95,
    baseBounty: 10,
    killVexBonus: 0,
    leakDamage: 2,
    colorHex: '#8D99AE',
    startsCloaked: false,
    enrageHpThreshold: 0,
    enrageSpeedMultiplier: 1,
    isBoss: false,
    bossSpawnThresholds: [],
  },
  AEGIS_WRAITH: {
    id: 'AEGIS_WRAITH',
    name: 'Aegis Wraith',
    roleTag: 'SHIELD',
    baseHp: 75,
    baseShield: 75,
    shieldRegenPerSec: 15,
    shieldRegenDelaySec: 2.5,
    armor: 0,
    baseSpeed: 1.25,
    baseBounty: 11,
    killVexBonus: 0,
    leakDamage: 1,
    colorHex: '#00F5D4',
    startsCloaked: false,
    enrageHpThreshold: 0,
    enrageSpeedMultiplier: 1,
    isBoss: false,
    bossSpawnThresholds: [],
  },
  VEIL_STALKER: {
    id: 'VEIL_STALKER',
    name: 'Veil Stalker',
    roleTag: 'CLOAK',
    baseHp: 65,
    baseShield: 0,
    shieldRegenPerSec: 0,
    shieldRegenDelaySec: 0,
    armor: 0,
    baseSpeed: 1.65,
    baseBounty: 12,
    killVexBonus: 0,
    leakDamage: 2,
    colorHex: '#9D4EDD',
    startsCloaked: true,
    enrageHpThreshold: 0,
    enrageSpeedMultiplier: 1,
    isBoss: false,
    bossSpawnThresholds: [],
  },
  CINDER_BRUTE: {
    id: 'CINDER_BRUTE',
    name: 'Cinder Brute',
    roleTag: 'BRUTE',
    baseHp: 240,
    baseShield: 0,
    shieldRegenPerSec: 0,
    shieldRegenDelaySec: 0,
    armor: 0,
    baseSpeed: 0.85,
    baseBounty: 18,
    killVexBonus: 0,
    leakDamage: 2,
    colorHex: '#FF3B30',
    startsCloaked: false,
    enrageHpThreshold: 0.4,
    enrageSpeedMultiplier: 1.4,
    isBoss: false,
    bossSpawnThresholds: [],
  },
  TITHE_WISP: {
    id: 'TITHE_WISP',
    name: 'Tithe Wisp',
    roleTag: 'TITHE',
    baseHp: 18,
    baseShield: 0,
    shieldRegenPerSec: 0,
    shieldRegenDelaySec: 0,
    armor: 0,
    baseSpeed: 2.1,
    baseBounty: 0,
    killVexBonus: 0,
    leakDamage: 1,
    colorHex: '#E0A96D',
    startsCloaked: false,
    enrageHpThreshold: 0,
    enrageSpeedMultiplier: 1,
    isBoss: false,
    bossSpawnThresholds: [],
  },
  GILDED_HUSK: {
    id: 'GILDED_HUSK',
    name: 'Gilded Husk',
    roleTag: 'MINI-BOSS',
    baseHp: 1100,
    baseShield: 0,
    shieldRegenPerSec: 0,
    shieldRegenDelaySec: 0,
    armor: 0.25,
    baseSpeed: 0.7,
    baseBounty: 120,
    killVexBonus: 30,
    leakDamage: 5,
    colorHex: '#E0A96D',
    startsCloaked: false,
    enrageHpThreshold: 0,
    enrageSpeedMultiplier: 1,
    isBoss: true,
    bossSpawnThresholds: [],
  },
  VEXED_WARDEN: {
    id: 'VEXED_WARDEN',
    name: 'Vexed Warden',
    roleTag: 'BOSS',
    baseHp: 3600,
    baseShield: 900,
    shieldRegenPerSec: 0,
    shieldRegenDelaySec: 0,
    armor: 0.3,
    baseSpeed: 0.55,
    baseBounty: 0,
    killVexBonus: 0,
    leakDamage: 10,
    colorHex: '#FF3B30',
    startsCloaked: false,
    enrageHpThreshold: 0,
    enrageSpeedMultiplier: 1,
    isBoss: true,
    bossSpawnThresholds: [0.75, 0.5, 0.25],
  },
};

export function waveHpScale(wave: number): number {
  const w = Math.max(1, wave) - 1;
  return 1 + 0.16 * w + 0.018 * w * w;
}

export function waveBountyScale(wave: number): number {
  if (wave <= 9) return 1.0;
  if (wave <= 12) return 0.8;
  return 0.6;
}

export interface ScaledEnemyStats {
  maxHp: number;
  maxShield: number;
  bounty: number;
}

export function computeEnemyStatsForWave(
  type: EnemyTypeId,
  wave: number,
): ScaledEnemyStats {
  const def = ENEMY_DEFINITIONS[type];
  if (def.isBoss) {
    return {
      maxHp: def.baseHp,
      maxShield: def.baseShield,
      bounty: def.baseBounty,
    };
  }

  const hpScale = waveHpScale(wave);
  const bountyScale = waveBountyScale(wave);

  return {
    maxHp: Math.round(def.baseHp * hpScale),
    maxShield: Math.round(def.baseShield * hpScale),
    bounty: Math.round(def.baseBounty * bountyScale),
  };
}
