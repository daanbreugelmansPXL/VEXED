import type { ContractOutcome, SimEvent } from '../core/events';
import type { SeededRNG } from '../core/rng';
import {
  CONTRACT_BREAK_LEAKS,
  CONTRACT_DURATION_TICKS,
  CONTRACT_FULL_VEX_BONUS,
  HEX_CONTRACT_DEFINITIONS,
  HEX_CONTRACT_ORDER,
  type HexContractId,
} from '../data/contracts';
import type { BoardState, EnemyEntity } from '../state/types';

export const VEIL_OF_ASH_SHIELD_RATIO = 0.3;
export const BLOOD_HASTE_SPEED_MULT = 1.25;
export const FRACTURED_GREED_DMG_MULT = 0.85;
export const FRACTURED_GREED_VEX_KILL_CASH = 8;

export function applyVeilOfAshToEnemy(enemy: EnemyEntity): void {
  const bonus = Math.round(enemy.maxHp * VEIL_OF_ASH_SHIELD_RATIO);
  if (bonus <= 0) return;
  enemy.maxShield += bonus;
  enemy.shield += bonus;
}

export function offerContractsForWave(
  board: BoardState,
  waveNumber: number,
  rng: SeededRNG | undefined,
  tick: number,
): SimEvent[] {
  if (!board.enableContracts) {
    board.offeredContracts = [];
    return [];
  }

  const isEvenOfferWave =
    waveNumber >= 2 && waveNumber <= 14 && waveNumber % 2 === 0;

  if (!isEvenOfferWave) {
    board.offeredContracts = [];
    return [];
  }

  if (board.activeContract !== null) {
    board.offeredContracts = [];
    return [];
  }

  const pool = [...HEX_CONTRACT_ORDER];
  const chosen: HexContractId[] = [];

  for (let i = 0; i < 2 && pool.length > 0; i += 1) {
    const idx = rng ? rng.int(0, pool.length - 1) : i;
    const picked = pool.splice(idx, 1)[0];
    if (picked) {
      chosen.push(picked);
    }
  }

  board.offeredContracts = chosen;
  return [
    {
      type: 'CONTRACTS_OFFERED',
      boardIndex: board.boardIndex,
      wave: waveNumber,
      contracts: [...chosen],
      tick,
    },
  ];
}

export function acceptContract(
  board: BoardState,
  contractId: HexContractId,
  tick: number,
): SimEvent[] {
  if (
    board.status !== 'PLAYING' ||
    board.activeContract !== null ||
    !board.offeredContracts.includes(contractId)
  ) {
    return [];
  }

  board.offeredContracts = [];
  board.activeContract = {
    id: contractId,
    remainingTicks: CONTRACT_DURATION_TICKS,
    totalTicks: CONTRACT_DURATION_TICKS,
    leaksTaken: 0,
  };

  if (contractId === 'IRON_TITHE') {
    const count = board.currentWave >= 8 ? 6 : 4;
    const intervalTicks = Math.round(0.55 * 60);
    for (let i = 0; i < count; i += 1) {
      board.spawnQueue.push({
        spawnTick: tick + i * intervalTicks,
        enemyType: 'IRON_HUSK',
        source: 'CONTRACT',
        waveNumber: Math.max(1, board.currentWave),
      });
    }
    board.spawnQueue.sort((a, b) => a.spawnTick - b.spawnTick);
  } else if (contractId === 'VEIL_OF_ASH') {
    for (const enemy of board.enemies) {
      if (enemy.hp > 0) {
        applyVeilOfAshToEnemy(enemy);
      }
    }
  }

  return [
    {
      type: 'CONTRACT_ACCEPTED',
      boardIndex: board.boardIndex,
      contractId,
      tick,
    },
  ];
}

export function dismissContracts(board: BoardState): void {
  board.offeredContracts = [];
}

export function resolveActiveContract(
  board: BoardState,
  outcome: ContractOutcome,
  tick: number,
): SimEvent[] {
  const contract = board.activeContract;
  if (!contract) return [];

  const def = HEX_CONTRACT_DEFINITIONS[contract.id];
  board.activeContract = null;

  let ecoGain = 0;
  let cashGain = 0;
  let vexGain = 0;

  if (outcome === 'FULL') {
    ecoGain = def.ecoReward;
    cashGain = def.cashReward;
    const vexBefore = board.vex;
    board.vex = Math.min(board.maxVex, board.vex + CONTRACT_FULL_VEX_BONUS);
    vexGain = board.vex - vexBefore;
    board.stats.contractsCompleted += 1;
    board.stats.contractsFullCleared += 1;
  } else if (outcome === 'PARTIAL') {
    ecoGain = Math.round(def.ecoReward * 0.5);
    cashGain = Math.round(def.cashReward * 0.5);
    board.stats.contractsCompleted += 1;
  }

  board.eco += ecoGain;
  board.cash += cashGain;
  board.stats.maxEcoReached = Math.max(board.stats.maxEcoReached, board.eco);

  return [
    {
      type: 'CONTRACT_RESOLVED',
      boardIndex: board.boardIndex,
      contractId: contract.id,
      outcome,
      ecoGain,
      cashGain,
      vexGain,
      tick,
    },
  ];
}

export function recordContractLeak(
  board: BoardState,
  leakDamage: number,
  tick: number,
): SimEvent[] {
  if (!board.activeContract) return [];
  board.activeContract.leaksTaken += leakDamage;
  if (board.activeContract.leaksTaken >= CONTRACT_BREAK_LEAKS) {
    return resolveActiveContract(board, 'BROKEN', tick);
  }
  return [];
}

export function stepBoardContracts(board: BoardState, tick: number): SimEvent[] {
  if (board.status !== 'PLAYING' || !board.activeContract) {
    return [];
  }

  board.activeContract.remainingTicks -= 1;
  if (board.activeContract.remainingTicks <= 0) {
    const outcome: ContractOutcome =
      board.activeContract.leaksTaken === 0 ? 'FULL' : 'PARTIAL';
    return resolveActiveContract(board, outcome, tick);
  }

  return [];
}
