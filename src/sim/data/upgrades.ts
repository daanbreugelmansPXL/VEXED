import type { TowerTypeId } from './towers';

export type UpgradePath = 'A' | 'B';

export const EVO_COST = 180;

export interface UpgradeTierDef {
  readonly name: string;
  readonly cost: number;
  readonly description: string;
}

export interface TowerUpgradeTree {
  readonly pathA: readonly [UpgradeTierDef, UpgradeTierDef];
  readonly pathB: readonly [UpgradeTierDef, UpgradeTierDef];
  readonly evoName: string;
  readonly evoTarget: number;
  readonly evoProgressLabel: string;
  readonly evoDescription: string;
}

export const TOWER_UPGRADE_TREES: Readonly<Record<TowerTypeId, TowerUpgradeTree>> = {
  CINDER_SPIRE: {
    pathA: [
      {
        name: 'Crucible',
        cost: 110,
        description: 'Direct hits shred 30% Armor for 4.0s',
      },
      {
        name: 'Slag Mortar',
        cost: 240,
        description: 'Every 3rd shot deals 2.2× dmg, 1.3t splash & SLAG_FIRE (25 DPS)',
      },
    ],
    pathB: [
      {
        name: 'Wildfire',
        cost: 100,
        description: 'Scorched deaths spread Scorch to 2 enemies within 1.6t',
      },
      {
        name: 'Flare Storm',
        cost: 220,
        description: '+40% Fire Rate; Scorch ticks can Vex-crit (+30%)',
      },
    ],
    evoName: 'Ashen Monolith',
    evoTarget: 4000,
    evoProgressLabel: 'Burn DMG',
    evoDescription: 'Direct hits on Vexed trigger +45% 1.2t ember shockwave',
  },
  TAR_CENSER: {
    pathA: [
      {
        name: 'Mire',
        cost: 95,
        description: 'Drenched slow increases to 45% for 4.5s',
      },
      {
        name: 'Sump Pools',
        cost: 210,
        description: 'Leaves up to 2 TAR_POOLs (1.2t) that halve Shield regen',
      },
    ],
    pathB: [
      {
        name: 'Black Bile',
        cost: 105,
        description: 'Drenched enemies take +20% damage from all sources',
      },
      {
        name: 'Soul Tar',
        cost: 230,
        description: 'Drenched deaths grant +2 Cash & +0.6t Vex Cascade radius',
      },
    ],
    evoName: 'Abyssal Caldera',
    evoTarget: 120,
    evoProgressLabel: 'Slowed',
    evoDescription: '6s pulse drenches 2.8t + linked Chemistry deals +25% dmg',
  },
  SHARD_RAIL: {
    pathA: [
      {
        name: 'Impale',
        cost: 120,
        description: 'Pierce rises to 4; +15% bonus dmg per pierced target',
      },
      {
        name: 'Focus Lock',
        cost: 260,
        description: 'Repeated hits on same target stack +12% dmg (max 8)',
      },
    ],
    pathB: [
      {
        name: 'Shatterbolt',
        cost: 115,
        description: 'Deals 2.0× damage against Shields',
      },
      {
        name: 'Aegis Breaker',
        cost: 245,
        description: 'Breaking a Shield detonates 40% maxShield pure AoE + 1s stun',
      },
    ],
    evoName: 'Rift Lance',
    evoTarget: 35,
    evoProgressLabel: 'Vex Kills',
    evoDescription: 'Infinite pierce & spawns 2 RIFT_TRAIL zones (30 DPS)',
  },
  LANTERN_WARD: {
    pathA: [
      {
        name: "Seer's Gaze",
        cost: 100,
        description: 'Permanently uncloaks & grants +35% extra crit damage',
      },
      {
        name: 'Tri-Beam',
        cost: 225,
        description: 'Targets up to 3 enemies & refreshes Vexed to 4.0s',
      },
    ],
    pathB: [
      {
        name: 'Choir Beacon',
        cost: 110,
        description: 'Adjacent towers gain +15% attack speed (non-stacking)',
      },
      {
        name: 'Radiant Tithe',
        cost: 240,
        description: 'Aura shares True Sight & +50% Vex charge on Vexed kills',
      },
    ],
    evoName: 'Eclipse Pharos',
    evoTarget: 60,
    evoProgressLabel: 'Ward Score',
    evoDescription: '2.0t aura + 5s pulse strips 20% maxShield in 3.2t',
  },
  BONE_REAPER: {
    pathA: [
      {
        name: 'Harvest',
        cost: 105,
        description: 'Executes unshielded non-bosses below 15% HP',
      },
      {
        name: 'Endless Scythe',
        cost: 235,
        description: 'Unlimited cleave targets; executes cut cooldown by 35%',
      },
    ],
    pathB: [
      {
        name: 'Bleed Totem',
        cost: 115,
        description: 'Unshielded cleaves inflict Rupture (14 DPS pure, 3.0s)',
      },
      {
        name: 'Hemorrhage',
        cost: 250,
        description: 'Rupture doubles (28 DPS) on enemies moving faster than base',
      },
    ],
    evoName: 'Ossuary Maw',
    evoTarget: 40,
    evoProgressLabel: 'Kills',
    evoDescription: 'Range 2.1t; every 4th cleave pulls non-bosses 0.5t back',
  },
  HEX_CONDUIT: {
    pathA: [
      {
        name: 'Arc Web',
        cost: 125,
        description: 'Chain 5 targets & extend Vexed +2.0s (cap 6.0s)',
      },
      {
        name: 'Resonant Surge',
        cost: 270,
        description: 'Jumps onto Vexed targets gain +25% dmg per hop',
      },
    ],
    pathB: [
      {
        name: 'Soul Siphon',
        cost: 115,
        description: 'Every 5th Vexed kill within 3.0t grants +12 Cash',
      },
      {
        name: 'Rift Dynamo',
        cost: 255,
        description: '+100% Vex on Vexed kills; reduces power CDs by 0.4s',
      },
    ],
    evoName: 'Sovereign Rift',
    evoTarget: 50,
    evoProgressLabel: 'Vex Triggers',
    evoDescription: '+25% speed tether to nearest ally & 5th chain 60 AoE',
  },
};
