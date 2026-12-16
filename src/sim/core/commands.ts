import type { HexContractId } from '../data/contracts';
import type { TowerTypeId } from '../data/towers';
import type { UpgradePath } from '../data/upgrades';
import type { MatchOptions, SimSpeed, TargetingMode } from '../state/types';

export type Command =
  | { type: 'SET_PAUSE'; paused: boolean }
  | { type: 'TOGGLE_PAUSE' }
  | { type: 'SET_SPEED'; speed: SimSpeed }
  | { type: 'TOGGLE_SPEED' }
  | { type: 'TRIGGER_TITHE'; boardIndex?: number }
  | { type: 'CALL_WAVE_EARLY'; boardIndex?: number }
  | {
      type: 'PLACE_TOWER';
      boardIndex?: number;
      towerType: TowerTypeId;
      gx: number;
      gy: number;
    }
  | { type: 'SELL_TOWER'; boardIndex?: number; towerId: string }
  | {
      type: 'SET_TARGETING';
      boardIndex?: number;
      towerId: string;
      targeting: TargetingMode;
    }
  | {
      type: 'UPGRADE_TOWER';
      boardIndex?: number;
      towerId: string;
      path: UpgradePath;
    }
  | { type: 'EVOLVE_TOWER'; boardIndex?: number; towerId: string }
  | {
      type: 'ACCEPT_CONTRACT';
      boardIndex?: number;
      contractId: HexContractId;
    }
  | { type: 'DISMISS_CONTRACTS'; boardIndex?: number }
  | {
      type: 'ACTIVATE_POWER';
      boardIndex?: number;
      power: 'OVER_VEX';
      towerId: string;
    }
  | {
      type: 'ACTIVATE_POWER';
      boardIndex?: number;
      power: 'RIFT_SHACKLE';
      x: number;
      y: number;
    }
  | {
      type: 'ACTIVATE_POWER';
      boardIndex?: number;
      power: 'CATACLYSM';
    }
  | { type: 'DEBUG_SMITE_ENEMY'; boardIndex?: number; enemyId: string; damage?: number }
  | { type: 'RESTART_MATCH'; seed?: number; options?: MatchOptions };
