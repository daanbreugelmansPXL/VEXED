export type HexContractId =
  | 'BLOOD_HASTE'
  | 'IRON_TITHE'
  | 'VEIL_OF_ASH'
  | 'FRACTURED_GREED';

export interface HexContractDefinition {
  readonly id: HexContractId;
  readonly name: string;
  readonly riskSummary: string;
  readonly rewardSummary: string;
  readonly ecoReward: number;
  readonly cashReward: number;
}

export const CONTRACT_DURATION_TICKS = 25 * 60; // 1500 ticks (25.0s)
export const CONTRACT_BREAK_LEAKS = 3;
export const CONTRACT_FULL_VEX_BONUS = 15;

export const HEX_CONTRACT_ORDER: readonly HexContractId[] = [
  'BLOOD_HASTE',
  'IRON_TITHE',
  'VEIL_OF_ASH',
  'FRACTURED_GREED',
];

export const HEX_CONTRACT_DEFINITIONS: Readonly<
  Record<HexContractId, HexContractDefinition>
> = {
  BLOOD_HASTE: {
    id: 'BLOOD_HASTE',
    name: 'Blood Haste',
    riskSummary: 'All enemies gain +25% movespeed for 25s',
    rewardSummary: '+25 Eco · +80 Cash',
    ecoReward: 25,
    cashReward: 80,
  },
  IRON_TITHE: {
    id: 'IRON_TITHE',
    name: 'Iron Tithe',
    riskSummary: 'Spawns extra Iron Husk rush pack (4/6)',
    rewardSummary: '+30 Eco · +110 Cash',
    ecoReward: 30,
    cashReward: 110,
  },
  VEIL_OF_ASH: {
    id: 'VEIL_OF_ASH',
    name: 'Veil of Ash',
    riskSummary: 'All enemies gain +30% Max HP bonus Shield',
    rewardSummary: '+20 Eco · +140 Cash',
    ecoReward: 20,
    cashReward: 140,
  },
  FRACTURED_GREED: {
    id: 'FRACTURED_GREED',
    name: 'Fractured Greed',
    riskSummary: 'Towers -15% DMG (Vexed kills +8 Cash)',
    rewardSummary: '+35 Eco permanent',
    ecoReward: 35,
    cashReward: 0,
  },
};
