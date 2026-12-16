import type { SimEvent } from '../core/events';
import type { SeededRNG } from '../core/rng';
import {
  ENEMY_DEFINITIONS,
  type EnemyTypeId,
  computeEnemyStatsForWave,
} from '../data/enemies';
import { MAX_WAVES, getWaveDefinition } from '../data/waves';
import type { BoardState, EnemyEntity, MapDefinition } from '../state/types';
import {
  applyVeilOfAshToEnemy,
  offerContractsForWave,
  resolveActiveContract,
} from './contracts';
import { samplePathAtDistance } from './pathing';

export const PREP_DURATION_TICKS = 8 * 60; // 480 ticks (8s)
export const WAVE_DURATION_TICKS = 24 * 60; // 1440 ticks (24s)
export const WAVE_CLEAR_CAP_TICKS = 5 * 60; // 300 ticks (5s)

const UNCLOAK_DISTANCE_TO_EXIT = 2.0;

export function spawnEnemyOnBoard(
  board: BoardState,
  map: MapDefinition,
  enemyType: EnemyTypeId,
  waveNumber: number,
  tick: number,
  initialDistance = 0,
): { enemy: EnemyEntity; event: SimEvent } {
  const def = ENEMY_DEFINITIONS[enemyType];
  const stats = computeEnemyStatsForWave(enemyType, Math.max(1, waveNumber));

  board.nextEntitySeq += 1;
  const id = `enemy-${board.boardIndex}-${board.nextEntitySeq}`;

  const clampedDist = Math.max(0, Math.min(initialDistance, map.totalPathLength));
  const sample = samplePathAtDistance(map.waypoints, clampedDist);
  const remainingDist = map.totalPathLength - clampedDist;

  const enemy: EnemyEntity = {
    id,
    type: enemyType,
    x: sample.x,
    y: sample.y,
    prevX: sample.x,
    prevY: sample.y,
    distanceTraveled: clampedDist,
    progress: map.totalPathLength > 0 ? clampedDist / map.totalPathLength : 0,
    waypointIndex: sample.waypointIndex,
    hp: stats.maxHp,
    maxHp: stats.maxHp,
    shield: stats.maxShield,
    maxShield: stats.maxShield,
    armor: def.armor,
    baseSpeed: def.baseSpeed,
    bounty: stats.bounty,
    killVexBonus: def.killVexBonus,
    leakDamage: def.leakDamage,
    isBoss: def.isBoss,
    cloaked: def.startsCloaked && remainingDist > UNCLOAK_DISTANCE_TO_EXIT,
    revealedByTrueSight: false,
    permanentlyUncloaked: false,
    enraged: false,
    marks: {},
    vexedRemainingSec: 0,
    vexCascadeDepth: 0,
    stunRemainingSec: 0,
    shackleRemainingSec: 0,
    scorchRemainingSec: 0,
    scorchDps: 0,
    scorchSourceTowerId: null,
    hellfireRemainingSec: 0,
    hellfireDps: 0,
    hellfireSourceTowerId: null,
    drenchedRemainingSec: 0,
    drenchedSlowFactor: 0,
    drenchedDamageAmp: 0,
    drenchedBonusCash: 0,
    drenchedVexSpreadBonus: 0,
    armorShredRemainingSec: 0,
    armorShredAmount: 0,
    revealedCritAmp: 0,
    ruptureRemainingSec: 0,
    ruptureBaseDps: 0,
    ruptureDoubleOnFast: false,
    ruptureSourceTowerId: null,
    scorchCanVexCrit: false,
    riftDynamoMarked: false,
    slowedByTowerIds: [],
    uncloakedByTowerIds: [],
    inTarPool: false,
    timeSinceDamaged: 0,
    lastDamagedTick: -999,
    triggeredThresholds: [],
  };

  if (board.activeContract?.id === 'VEIL_OF_ASH') {
    applyVeilOfAshToEnemy(enemy);
  }

  board.enemies.push(enemy);

  return {
    enemy,
    event: {
      type: 'ENEMY_SPAWNED',
      boardIndex: board.boardIndex,
      enemyId: enemy.id,
      enemyType: enemy.type,
      tick,
    },
  };
}

export function hasPendingWaveSpawns(board: BoardState): boolean {
  return board.spawnQueue.some((item) => item.source === 'WAVE');
}

export function scheduleWaveSpawns(
  board: BoardState,
  waveNumber: number,
  currentTick: number,
): void {
  const waveDef = getWaveDefinition(waveNumber);
  if (!waveDef) return;

  for (const group of waveDef.groups) {
    for (let i = 0; i < group.count; i += 1) {
      const offsetTicks = Math.round((group.startDelaySec + i * group.intervalSec) * 60);
      board.spawnQueue.push({
        spawnTick: currentTick + offsetTicks,
        enemyType: group.type,
        source: 'WAVE',
        waveNumber,
      });
    }
  }

  board.spawnQueue.sort((a, b) => a.spawnTick - b.spawnTick);
}

export function startWave(
  board: BoardState,
  waveNumber: number,
  currentTick: number,
  rng?: SeededRNG,
): SimEvent[] {
  const clampedWave = Math.min(MAX_WAVES, Math.max(1, waveNumber));
  board.status = 'PLAYING';
  board.currentWave = clampedWave;
  board.waveTimerTicks = clampedWave < board.maxWaves ? WAVE_DURATION_TICKS : 0;

  scheduleWaveSpawns(board, clampedWave, currentTick);

  const offerEvents = offerContractsForWave(board, clampedWave, rng, currentTick);

  return [
    {
      type: 'WAVE_STARTED',
      boardIndex: board.boardIndex,
      wave: clampedWave,
      tick: currentTick,
    },
    ...offerEvents,
  ];
}

function processDueSpawns(
  board: BoardState,
  map: MapDefinition,
  currentTick: number,
): SimEvent[] {
  if (board.spawnQueue.length === 0) return [];
  const events: SimEvent[] = [];

  while (board.spawnQueue.length > 0 && board.spawnQueue[0]!.spawnTick <= currentTick) {
    const item = board.spawnQueue.shift()!;
    const { event } = spawnEnemyOnBoard(
      board,
      map,
      item.enemyType,
      item.waveNumber,
      currentTick,
    );
    events.push(event);
  }

  return events;
}

export function checkVictoryCondition(board: BoardState, currentTick: number): SimEvent[] {
  if (
    board.status === 'PLAYING' &&
    board.currentWave >= board.maxWaves &&
    board.spawnQueue.length === 0 &&
    board.enemies.length === 0 &&
    board.hp > 0
  ) {
    const contractEvents = board.activeContract
      ? resolveActiveContract(
          board,
          board.activeContract.leaksTaken === 0 ? 'FULL' : 'PARTIAL',
          currentTick,
        )
      : [];
    board.status = 'VICTORY';
    return [
      ...contractEvents,
      {
        type: 'MATCH_ENDED',
        boardIndex: board.boardIndex,
        status: 'VICTORY',
        tick: currentTick,
      },
    ];
  }
  return [];
}

export function stepBoardWaves(
  board: BoardState,
  map: MapDefinition,
  currentTick: number,
  rng?: SeededRNG,
): SimEvent[] {
  if (board.status === 'VICTORY' || board.status === 'DEFEAT') {
    return [];
  }

  const events: SimEvent[] = [];

  if (board.status === 'PREP') {
    if (board.waveTimerTicks > 0) {
      board.waveTimerTicks -= 1;
    }
    if (board.waveTimerTicks <= 0) {
      events.push(...startWave(board, 1, currentTick, rng));
      events.push(...processDueSpawns(board, map, currentTick));
    }
    return events;
  }

  // PLAYING state
  events.push(...processDueSpawns(board, map, currentTick));

  if (board.currentWave < board.maxWaves) {
    if (
      !hasPendingWaveSpawns(board) &&
      board.enemies.length === 0 &&
      board.waveTimerTicks > WAVE_CLEAR_CAP_TICKS
    ) {
      board.waveTimerTicks = WAVE_CLEAR_CAP_TICKS;
    }

    if (board.waveTimerTicks > 0) {
      board.waveTimerTicks -= 1;
    }

    if (board.waveTimerTicks <= 0) {
      events.push(...startWave(board, board.currentWave + 1, currentTick, rng));
      events.push(...processDueSpawns(board, map, currentTick));
    }
  } else {
    events.push(...checkVictoryCondition(board, currentTick));
  }

  return events;
}
