import type { SimEvent } from '../core/events';
import type { SeededRNG } from '../core/rng';
import type { BoardState } from '../state/types';
import { hasPendingWaveSpawns, startWave } from './waves';

export const ECO_INTERVAL_TICKS = 360; // 6.0s at 60Hz
export const TITHE_COST = 60;
export const TITHE_ECO_GAIN = 12;
export const TITHE_COOLDOWN_TICKS = 4 * 60; // 240 ticks (4.0s)
export const TITHE_WISP_COUNT = 3;
export const TITHE_WISP_INTERVAL_TICKS = Math.round(0.35 * 60); // 21 ticks
export const EARLY_CALL_VEX_BONUS = 8;
export const PASSIVE_VEX_PER_TICK = 1 / 60;

export function canTriggerTithe(board: BoardState): boolean {
  return (
    board.status === 'PLAYING' &&
    board.cash >= TITHE_COST &&
    board.titheCooldownTicks === 0
  );
}

export function canCallWaveEarly(board: BoardState): boolean {
  if (board.status === 'PREP') {
    return true;
  }
  if (board.status === 'PLAYING') {
    return board.currentWave < board.maxWaves && !hasPendingWaveSpawns(board);
  }
  return false;
}

export function computeEarlyCallBonusCash(board: BoardState): number {
  if (board.status !== 'PLAYING' || !canCallWaveEarly(board)) {
    return 0;
  }
  const remainingSec = board.waveTimerTicks / 60;
  return Math.round(5 + remainingSec * 0.6);
}

export function triggerTithe(board: BoardState, currentTick: number): SimEvent[] {
  if (!canTriggerTithe(board)) {
    return [];
  }

  board.cash -= TITHE_COST;
  board.eco += TITHE_ECO_GAIN;
  board.stats.maxEcoReached = Math.max(board.stats.maxEcoReached, board.eco);
  board.titheCooldownTicks = TITHE_COOLDOWN_TICKS;

  const waveNum = Math.max(1, board.currentWave);
  for (let i = 0; i < TITHE_WISP_COUNT; i += 1) {
    board.spawnQueue.push({
      spawnTick: currentTick + i * TITHE_WISP_INTERVAL_TICKS,
      enemyType: 'TITHE_WISP',
      source: 'TITHE',
      waveNumber: waveNum,
    });
  }
  board.spawnQueue.sort((a, b) => a.spawnTick - b.spawnTick);

  return [
    {
      type: 'TITHE_TRIGGERED',
      boardIndex: board.boardIndex,
      cost: TITHE_COST,
      ecoGain: TITHE_ECO_GAIN,
      newEco: board.eco,
      tick: currentTick,
    },
  ];
}

export function callWaveEarly(
  board: BoardState,
  currentTick: number,
  rng?: SeededRNG,
): SimEvent[] {
  if (!canCallWaveEarly(board)) {
    return [];
  }

  if (board.status === 'PREP') {
    const startEvents = startWave(board, 1, currentTick, rng);
    return [
      ...startEvents,
      {
        type: 'WAVE_CALLED_EARLY',
        boardIndex: board.boardIndex,
        wave: 1,
        bonusCash: 0,
        bonusVex: 0,
        tick: currentTick,
      },
    ];
  }

  const bonusCash = computeEarlyCallBonusCash(board);
  const vexBefore = board.vex;
  board.cash += bonusCash;
  board.vex = Math.min(board.maxVex, board.vex + EARLY_CALL_VEX_BONUS);
  const actualVexGain = board.vex - vexBefore;

  const nextWave = board.currentWave + 1;
  const startEvents = startWave(board, nextWave, currentTick, rng);

  return [
    {
      type: 'WAVE_CALLED_EARLY',
      boardIndex: board.boardIndex,
      wave: nextWave,
      bonusCash,
      bonusVex: actualVexGain,
      tick: currentTick,
    },
    ...startEvents,
  ];
}

export function stepBoardEconomy(board: BoardState, currentTick: number): SimEvent[] {
  if (board.status !== 'PLAYING') {
    return [];
  }

  const events: SimEvent[] = [];

  if (board.titheCooldownTicks > 0) {
    board.titheCooldownTicks -= 1;
  }

  if (board.ecoTimerTicks > 0) {
    board.ecoTimerTicks -= 1;
  }

  if (board.ecoTimerTicks <= 0) {
    board.cash += board.eco;
    board.ecoTimerTicks = ECO_INTERVAL_TICKS;
    events.push({
      type: 'ECO_TICK',
      boardIndex: board.boardIndex,
      amount: board.eco,
      newCash: board.cash,
      tick: currentTick,
    });
  }

  if (board.enemies.length > 0 && board.vex < board.maxVex) {
    board.vex = Math.min(board.maxVex, board.vex + PASSIVE_VEX_PER_TICK);
  }

  return events;
}

export function computeRunSoulsEarned(
  board: Pick<BoardState, 'currentWave' | 'status' | 'stats'>,
): number {
  return Math.round(
    board.currentWave * 15 +
      (board.status === 'VICTORY' ? 120 : 0) +
      board.stats.vexedKills * 0.5,
  );
}
