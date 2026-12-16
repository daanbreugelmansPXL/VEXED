import type { ChemistryKind } from '../data/chemistry';
import type { HexContractId } from '../data/contracts';
import type { EnemyTypeId } from '../data/enemies';
import type { VexPowerId } from '../data/powers';
import type { TowerAttackKind, TowerTypeId } from '../data/towers';
import type { UpgradePath } from '../data/upgrades';
import type { GridPoint, SimSpeed, TargetingMode } from '../state/types';

export type ContractOutcome = 'FULL' | 'PARTIAL' | 'BROKEN';

export type GroundPulseKind =
  | 'CALDERA'
  | 'PHAROS'
  | 'AEGIS_BREAK'
  | 'ASHEN_NOVA'
  | 'MINI_CATACLYSM';

export type SimEvent =
  | { type: 'TICK_ADVANCED'; tick: number }
  | { type: 'PAUSE_CHANGED'; paused: boolean; tick: number }
  | { type: 'SPEED_CHANGED'; speed: SimSpeed; tick: number }
  | {
      type: 'ECO_TICK';
      boardIndex: number;
      amount: number;
      newCash: number;
      tick: number;
    }
  | {
      type: 'TITHE_TRIGGERED';
      boardIndex: number;
      cost: number;
      ecoGain: number;
      newEco: number;
      tick: number;
    }
  | {
      type: 'WAVE_STARTED';
      boardIndex: number;
      wave: number;
      tick: number;
    }
  | {
      type: 'WAVE_CALLED_EARLY';
      boardIndex: number;
      wave: number;
      bonusCash: number;
      bonusVex: number;
      tick: number;
    }
  | {
      type: 'TOWER_PLACED';
      boardIndex: number;
      towerId: string;
      towerType: TowerTypeId;
      gx: number;
      gy: number;
      onConduit: boolean;
      cost: number;
      tick: number;
    }
  | {
      type: 'TOWER_SOLD';
      boardIndex: number;
      towerId: string;
      refund: number;
      tick: number;
    }
  | {
      type: 'TOWER_TARGETING_CHANGED';
      boardIndex: number;
      towerId: string;
      targeting: TargetingMode;
      tick: number;
    }
  | {
      type: 'TOWER_UPGRADED';
      boardIndex: number;
      towerId: string;
      path: UpgradePath;
      newTier: number;
      cost: number;
      tick: number;
    }
  | {
      type: 'TOWER_EVOLVED';
      boardIndex: number;
      towerId: string;
      towerType: TowerTypeId;
      gx: number;
      gy: number;
      cost: number;
      tick: number;
    }
  | {
      type: 'TOWER_DISABLED';
      boardIndex: number;
      towerId: string;
      durationTicks: number;
      tick: number;
    }
  | {
      type: 'TOWER_OVERHEATED';
      boardIndex: number;
      towerId: string;
      durationTicks: number;
      tick: number;
    }
  | {
      type: 'TOWER_FIRED';
      boardIndex: number;
      towerId: string;
      towerType: TowerTypeId;
      attackKind: TowerAttackKind;
      origin: GridPoint;
      points: GridPoint[];
      cleaveRadius?: number;
      tick: number;
    }
  | {
      type: 'SPLASH_IMPACT';
      boardIndex: number;
      towerType: TowerTypeId;
      x: number;
      y: number;
      radius: number;
      tick: number;
    }
  | {
      type: 'GROUND_PULSE';
      boardIndex: number;
      kind: GroundPulseKind;
      x: number;
      y: number;
      radius: number;
      colorHex: string;
      tick: number;
    }
  | {
      type: 'VEX_TRIGGERED';
      boardIndex: number;
      enemyId: string;
      sourceTowerId: string;
      tick: number;
    }
  | {
      type: 'VEX_DETONATED';
      boardIndex: number;
      x: number;
      y: number;
      radius: number;
      spreadTargetIds: string[];
      hopDepth: number;
      tick: number;
    }
  | {
      type: 'CHEMISTRY_PROC';
      boardIndex: number;
      kind: ChemistryKind;
      linkId: string;
      origin: GridPoint;
      points: GridPoint[];
      radius?: number;
      tick: number;
    }
  | {
      type: 'POWER_ACTIVATED';
      boardIndex: number;
      power: VexPowerId;
      towerId?: string;
      x?: number;
      y?: number;
      radius?: number;
      points?: GridPoint[];
      tick: number;
    }
  | {
      type: 'CONTRACTS_OFFERED';
      boardIndex: number;
      wave: number;
      contracts: HexContractId[];
      tick: number;
    }
  | {
      type: 'CONTRACT_ACCEPTED';
      boardIndex: number;
      contractId: HexContractId;
      tick: number;
    }
  | {
      type: 'CONTRACT_RESOLVED';
      boardIndex: number;
      contractId: HexContractId;
      outcome: ContractOutcome;
      ecoGain: number;
      cashGain: number;
      vexGain: number;
      tick: number;
    }
  | {
      type: 'ENEMY_SPAWNED';
      boardIndex: number;
      enemyId: string;
      enemyType: EnemyTypeId;
      tick: number;
    }
  | {
      type: 'ENEMY_DAMAGED';
      boardIndex: number;
      enemyId: string;
      x: number;
      y: number;
      shieldDamage: number;
      hpDamage: number;
      isVexCrit: boolean;
      tick: number;
    }
  | {
      type: 'ENEMY_ENRAGED';
      boardIndex: number;
      enemyId: string;
      tick: number;
    }
  | {
      type: 'ENEMY_UNCLOAKED';
      boardIndex: number;
      enemyId: string;
      tick: number;
    }
  | {
      type: 'BOSS_THRESHOLD_TRIGGERED';
      boardIndex: number;
      enemyId: string;
      threshold: number;
      spawnedIds: string[];
      tick: number;
    }
  | {
      type: 'ENEMY_KILLED';
      boardIndex: number;
      enemyId: string;
      enemyType: EnemyTypeId;
      x: number;
      y: number;
      bounty: number;
      vexGain: number;
      tick: number;
    }
  | {
      type: 'ENEMY_LEAKED';
      boardIndex: number;
      enemyId: string;
      enemyType: EnemyTypeId;
      leakDamage: number;
      remainingHp: number;
      tick: number;
    }
  | {
      type: 'MATCH_ENDED';
      boardIndex: number;
      status: 'VICTORY' | 'DEFEAT';
      tick: number;
    }
  | {
      type: 'MATCH_RESTARTED';
      seed: number;
      tick: number;
    };
