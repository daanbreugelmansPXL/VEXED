export type VexPowerId = 'OVER_VEX' | 'RIFT_SHACKLE' | 'CATACLYSM';

export interface VexPowerDefinition {
  readonly id: VexPowerId;
  readonly name: string;
  readonly hotkey: string;
  readonly cost: number;
  readonly cooldownTicks: number;
  readonly accentHex: string;
  readonly description: string;
}

export const VEX_POWER_ORDER: readonly VexPowerId[] = [
  'OVER_VEX',
  'RIFT_SHACKLE',
  'CATACLYSM',
];

export const VEX_POWER_DEFINITIONS: Readonly<Record<VexPowerId, VexPowerDefinition>> = {
  OVER_VEX: {
    id: 'OVER_VEX',
    name: 'Over-Vex',
    hotkey: 'Q',
    cost: 35,
    cooldownTicks: 12 * 60, // 720 ticks
    accentHex: '#FF9500',
    description: '+120% fire rate & forced Vex crits for 5.0s, then 2.5s Overheat',
  },
  RIFT_SHACKLE: {
    id: 'RIFT_SHACKLE',
    name: 'Rift Shackle',
    hotkey: 'W',
    cost: 45,
    cooldownTicks: 16 * 60, // 960 ticks
    accentHex: '#9D4EDD',
    description: '2.2t zone: applies Vexed, -45% slow (3.5s) & permanent uncloak',
  },
  CATACLYSM: {
    id: 'CATACLYSM',
    name: 'Cataclysm',
    hotkey: 'E',
    cost: 75,
    cooldownTicks: 25 * 60, // 1500 ticks
    accentHex: '#00F5D4',
    description: 'Detonates all Vexed enemies for 120 + 18% Max HP pure dmg & 1s stun',
  },
};
