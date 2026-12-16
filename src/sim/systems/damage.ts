import type { SimEvent } from '../core/events';
import { ENEMY_DEFINITIONS } from '../data/enemies';
import { getMapById } from '../data/maps';
import type { BoardState, EnemyEntity, MapDefinition } from '../state/types';
import { spawnEnemyOnBoard } from './waves';

export interface DamageOptions {
  pure?: boolean;
  shieldMultiplier?: number;
  sourceTowerId?: string | null;
  tick: number;
}

const BOSS_THRESHOLD_SPAWN_COUNT = 4;
const BOSS_TOWER_DISABLE_TICKS = 180; // 3.0s at 60Hz

/**
 * Shared enemy damage pipeline:
 * 1. Shield absorbs first (scaled by optional shieldMultiplier)
 * 2. Remaining damage passes through Armor reduction (unless pure: true) into HP
 * 3. Evaluates Enrage (<40% HP), Boss thresholds (75/50/25%), and Death/Bounty
 */
export function applyEnemyDamage(
  board: BoardState,
  enemy: EnemyEntity,
  rawAmount: number,
  options: DamageOptions,
  map?: MapDefinition,
): SimEvent[] {
  if (rawAmount <= 0 || enemy.hp <= 0) {
    return [];
  }

  const events: SimEvent[] = [];
  const def = ENEMY_DEFINITIONS[enemy.type];
  const resolvedMap = map ?? getMapById(board.mapId);

  enemy.timeSinceDamaged = 0;
  enemy.lastDamagedTick = options.tick;

  const shieldMult = options.shieldMultiplier ?? 1;
  let shieldDamage = 0;
  let remainingRaw = rawAmount;

  if (enemy.shield > 0 && shieldMult > 0) {
    const effectiveShieldHit = rawAmount * shieldMult;
    if (enemy.shield >= effectiveShieldHit) {
      shieldDamage = effectiveShieldHit;
      enemy.shield -= effectiveShieldHit;
      remainingRaw = 0;
    } else {
      shieldDamage = enemy.shield;
      remainingRaw = rawAmount - enemy.shield / shieldMult;
      enemy.shield = 0;
    }
  }

  let hpDamage = 0;
  if (remainingRaw > 0) {
    hpDamage = options.pure ? remainingRaw : remainingRaw * (1 - enemy.armor);
    enemy.hp = Math.max(0, enemy.hp - hpDamage);
  }

  events.push({
    type: 'ENEMY_DAMAGED',
    boardIndex: board.boardIndex,
    enemyId: enemy.id,
    shieldDamage,
    hpDamage,
    tick: options.tick,
  });

  const sourceTower = options.sourceTowerId
    ? board.towers.find((t) => t.id === options.sourceTowerId)
    : undefined;
  if (sourceTower) {
    sourceTower.totalDamageDealt += shieldDamage + hpDamage;
  }

  // Cinder Brute Enrage (< 40% HP)
  if (
    !enemy.enraged &&
    def.enrageHpThreshold > 0 &&
    enemy.hp > 0 &&
    enemy.hp / enemy.maxHp < def.enrageHpThreshold
  ) {
    enemy.enraged = true;
    events.push({
      type: 'ENEMY_ENRAGED',
      boardIndex: board.boardIndex,
      enemyId: enemy.id,
      tick: options.tick,
    });
  }

  // Boss HP Threshold spawns (e.g. Vexed Warden 75% / 50% / 25%)
  if (def.bossSpawnThresholds.length > 0 && enemy.hp > 0) {
    const hpRatio = enemy.hp / enemy.maxHp;
    for (const threshold of def.bossSpawnThresholds) {
      if (hpRatio <= threshold && !enemy.triggeredThresholds.includes(threshold)) {
        enemy.triggeredThresholds.push(threshold);
        const spawnedIds: string[] = [];

        for (let i = 0; i < BOSS_THRESHOLD_SPAWN_COUNT; i += 1) {
          const { enemy: spawned, event: spawnEvent } = spawnEnemyOnBoard(
            board,
            resolvedMap,
            'VEIL_STALKER',
            Math.max(1, board.currentWave),
            options.tick,
            enemy.distanceTraveled,
          );
          spawnedIds.push(spawned.id);
          events.push(spawnEvent);
        }

        events.push({
          type: 'BOSS_THRESHOLD_TRIGGERED',
          boardIndex: board.boardIndex,
          enemyId: enemy.id,
          threshold,
          spawnedIds,
          tick: options.tick,
        });

        if (board.towers.length > 0) {
          let closest = board.towers[0]!;
          let bestDist = Math.hypot(closest.gx - enemy.x, closest.gy - enemy.y);
          for (let ti = 1; ti < board.towers.length; ti += 1) {
            const candidate = board.towers[ti]!;
            const d = Math.hypot(candidate.gx - enemy.x, candidate.gy - enemy.y);
            if (d < bestDist) {
              bestDist = d;
              closest = candidate;
            }
          }
          closest.disabledTicks = Math.max(
            closest.disabledTicks,
            BOSS_TOWER_DISABLE_TICKS,
          );
          events.push({
            type: 'TOWER_DISABLED',
            boardIndex: board.boardIndex,
            towerId: closest.id,
            durationTicks: BOSS_TOWER_DISABLE_TICKS,
            tick: options.tick,
          });
        }
      }
    }
  }

  // Death & Bounty resolution
  if (enemy.hp <= 0) {
    const idx = board.enemies.indexOf(enemy);
    if (idx !== -1) {
      board.enemies.splice(idx, 1);
    }

    if (sourceTower) {
      sourceTower.kills += 1;
    }

    board.cash += enemy.bounty;
    const vexBefore = board.vex;
    if (enemy.killVexBonus > 0) {
      board.vex = Math.min(board.maxVex, board.vex + enemy.killVexBonus);
    }
    const vexGain = board.vex - vexBefore;

    events.push({
      type: 'ENEMY_KILLED',
      boardIndex: board.boardIndex,
      enemyId: enemy.id,
      enemyType: enemy.type,
      bounty: enemy.bounty,
      vexGain,
      tick: options.tick,
    });
  }

  return events;
}

export function debugSmiteEnemy(
  board: BoardState,
  enemyId: string,
  damage: number,
  tick: number,
): SimEvent[] {
  const enemy = board.enemies.find((e) => e.id === enemyId);
  if (!enemy) return [];
  return applyEnemyDamage(board, enemy, damage, { tick });
}
