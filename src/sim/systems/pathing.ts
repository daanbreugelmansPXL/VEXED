import type { SimEvent } from '../core/events';
import { ENEMY_DEFINITIONS } from '../data/enemies';
import type {
  BoardState,
  EnemyEntity,
  GridPoint,
  MapDefinition,
} from '../state/types';
import { BLOOD_HASTE_SPEED_MULT, recordContractLeak } from './contracts';

export interface PathSample {
  x: number;
  y: number;
  waypointIndex: number;
}

/**
 * Samples sub-tile position along polyline waypoints at the given cumulative distance.
 */
export function samplePathAtDistance(
  waypoints: readonly GridPoint[],
  distance: number,
): PathSample {
  if (waypoints.length === 0) {
    return { x: 0, y: 0, waypointIndex: 0 };
  }
  if (waypoints.length === 1 || distance <= 0) {
    const start = waypoints[0]!;
    return { x: start.x, y: start.y, waypointIndex: 0 };
  }

  let remaining = distance;
  for (let i = 0; i < waypoints.length - 1; i += 1) {
    const a = waypoints[i]!;
    const b = waypoints[i + 1]!;
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    if (segLen <= 0) continue;

    if (remaining <= segLen) {
      const t = remaining / segLen;
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        waypointIndex: i,
      };
    }
    remaining -= segLen;
  }

  const end = waypoints[waypoints.length - 1]!;
  return {
    x: end.x,
    y: end.y,
    waypointIndex: waypoints.length - 1,
  };
}

export function getEffectiveSpeed(
  enemy: EnemyEntity,
  speedMultiplier = 1,
): number {
  if (enemy.stunRemainingSec > 0) {
    return 0;
  }

  const enrageMult = enemy.enraged
    ? ENEMY_DEFINITIONS[enemy.type].enrageSpeedMultiplier
    : 1.0;

  const slow = Math.max(
    enemy.drenchedRemainingSec > 0 ? enemy.drenchedSlowFactor : 0,
    enemy.hellfireRemainingSec > 0 ? 0.2 : 0,
    enemy.shackleRemainingSec > 0 ? 0.45 : 0,
  );

  return (
    enemy.baseSpeed *
    enrageMult *
    Math.max(0.1, 1 - slow) *
    speedMultiplier
  );
}

const EXIT_EPSILON = 1e-9;
const UNCLOAK_REMAINING_TILES = 2.0;

/**
 * Advances all enemies on a board by one fixed simulation step:
 * - Shield regeneration after delay
 * - Movement along waypoints
 * - Auto-uncloak near Exit
 * - Exit leak deduction & DEFEAT detection
 */
export function stepBoardPathing(
  board: BoardState,
  map: MapDefinition,
  dt: number,
  tick: number,
): SimEvent[] {
  if (board.status !== 'PLAYING') {
    return [];
  }

  const events: SimEvent[] = [];
  const totalLen = map.totalPathLength;
  if (totalLen <= 0) return events;

  const survivors: EnemyEntity[] = [];
  const hasteMult =
    board.activeContract?.id === 'BLOOD_HASTE' ? BLOOD_HASTE_SPEED_MULT : 1;

  for (const enemy of board.enemies) {
    const def = ENEMY_DEFINITIONS[enemy.type];

    enemy.prevX = enemy.x;
    enemy.prevY = enemy.y;
    enemy.timeSinceDamaged += dt;

    if (
      def.shieldRegenPerSec > 0 &&
      enemy.shield < enemy.maxShield &&
      enemy.timeSinceDamaged >= def.shieldRegenDelaySec
    ) {
      const regenMult = enemy.inTarPool ? 0.5 : 1.0;
      enemy.shield = Math.min(
        enemy.maxShield,
        enemy.shield + def.shieldRegenPerSec * regenMult * dt,
      );
    }

    enemy.distanceTraveled += getEffectiveSpeed(enemy, hasteMult) * dt;

    if (enemy.stunRemainingSec > 0) {
      survivors.push(enemy);
      continue;
    }

    if (enemy.distanceTraveled + EXIT_EPSILON >= totalLen) {
      board.hp = Math.max(0, board.hp - enemy.leakDamage);
      events.push({
        type: 'ENEMY_LEAKED',
        boardIndex: board.boardIndex,
        enemyId: enemy.id,
        enemyType: enemy.type,
        leakDamage: enemy.leakDamage,
        remainingHp: board.hp,
        tick,
      });

      events.push(...recordContractLeak(board, enemy.leakDamage, tick));

      if (board.hp <= 0 && board.status === 'PLAYING') {
        board.status = 'DEFEAT';
        events.push({
          type: 'MATCH_ENDED',
          boardIndex: board.boardIndex,
          status: 'DEFEAT',
          tick,
        });
      }
      continue;
    }

    const sample = samplePathAtDistance(map.waypoints, enemy.distanceTraveled);
    enemy.x = sample.x;
    enemy.y = sample.y;
    enemy.waypointIndex = sample.waypointIndex;
    enemy.progress = enemy.distanceTraveled / totalLen;

    const remainingDist = totalLen - enemy.distanceTraveled;
    if (enemy.cloaked && remainingDist <= UNCLOAK_REMAINING_TILES + EXIT_EPSILON) {
      enemy.cloaked = false;
      events.push({
        type: 'ENEMY_UNCLOAKED',
        boardIndex: board.boardIndex,
        enemyId: enemy.id,
        tick,
      });
    }

    survivors.push(enemy);
  }

  board.enemies = survivors;
  return events;
}
