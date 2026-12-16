import type { SimEvent } from '../core/events';
import { ENEMY_DEFINITIONS } from '../data/enemies';
import { getMapById } from '../data/maps';
import type { BoardState, EnemyEntity, MapDefinition } from '../state/types';
import {
  CASCADE_DAMAGE_RATIO,
  CASCADE_MAX_DEPTH,
  CASCADE_MAX_TARGETS,
  CASCADE_RADIUS,
  CASCADE_SPREAD_DURATION_SEC,
  VEX_CRIT_MULTIPLIER,
  VEX_KILL_CHARGE,
  VEX_KILL_CONDUIT_CHARGE,
} from './vex';
import { spawnEnemyOnBoard } from './waves';

export interface DamageOptions {
  pure?: boolean;
  shieldMultiplier?: number;
  sourceTowerId?: string | null;
  isDot?: boolean;
  forceVexCrit?: boolean;
  noVexCrit?: boolean;
  tick: number;
}

const BOSS_THRESHOLD_SPAWN_COUNT = 4;
const BOSS_TOWER_DISABLE_TICKS = 180; // 3.0s at 60Hz

/**
 * Shared enemy damage pipeline:
 * 1. VEXED +30% crit multiplier on direct hits
 * 2. Shield absorbs first (scaled by optional shieldMultiplier)
 * 3. Remaining damage passes through Armor reduction (unless pure: true) into HP
 * 4. Evaluates Enrage (<40% HP), Boss thresholds (75/50/25%), and Death + Vex Death Cascade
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

  const isVexCrit =
    !options.noVexCrit &&
    !options.isDot &&
    (enemy.vexedRemainingSec > 0 || Boolean(options.forceVexCrit));

  const effectiveAmount = isVexCrit ? rawAmount * VEX_CRIT_MULTIPLIER : rawAmount;

  const shieldMult = options.shieldMultiplier ?? 1;
  let shieldDamage = 0;
  let remainingRaw = effectiveAmount;

  if (enemy.shield > 0 && shieldMult > 0) {
    const effectiveShieldHit = effectiveAmount * shieldMult;
    if (enemy.shield >= effectiveShieldHit) {
      shieldDamage = effectiveShieldHit;
      enemy.shield -= effectiveShieldHit;
      remainingRaw = 0;
    } else {
      shieldDamage = enemy.shield;
      remainingRaw = effectiveAmount - enemy.shield / shieldMult;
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
    isVexCrit,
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

  // Death, Bounty & VEXED Death Cascade resolution
  if (enemy.hp <= 0) {
    const wasVexed = enemy.vexedRemainingSec > 0;
    const deathX = enemy.x;
    const deathY = enemy.y;
    const deathMaxHp = enemy.maxHp;
    const deathDepth = enemy.vexCascadeDepth;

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
    if (wasVexed) {
      const killVex = sourceTower?.onConduit
        ? VEX_KILL_CONDUIT_CHARGE
        : VEX_KILL_CHARGE;
      board.vex = Math.min(board.maxVex, board.vex + killVex);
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

    if (wasVexed && deathDepth < CASCADE_MAX_DEPTH) {
      const nearby = board.enemies
        .filter(
          (other) =>
            other.hp > 0 &&
            Math.hypot(other.x - deathX, other.y - deathY) <= CASCADE_RADIUS + 1e-9,
        )
        .sort((a, b) => {
          const da = Math.hypot(a.x - deathX, a.y - deathY);
          const db = Math.hypot(b.x - deathX, b.y - deathY);
          return Math.abs(da - db) > 1e-9
            ? da - db
            : b.distanceTraveled - a.distanceTraveled;
        })
        .slice(0, CASCADE_MAX_TARGETS);

      if (nearby.length > 0) {
        const nextDepth = deathDepth + 1;
        const spreadTargetIds = nearby.map((t) => t.id);
        const cascadeDmg = deathMaxHp * CASCADE_DAMAGE_RATIO;

        events.push({
          type: 'VEX_DETONATED',
          boardIndex: board.boardIndex,
          x: deathX,
          y: deathY,
          radius: CASCADE_RADIUS,
          spreadTargetIds,
          hopDepth: nextDepth,
          tick: options.tick,
        });

        for (const target of nearby) {
          if (target.hp <= 0) continue;
          events.push(
            ...applyEnemyDamage(
              board,
              target,
              cascadeDmg,
              {
                pure: true,
                noVexCrit: true,
                sourceTowerId: options.sourceTowerId,
                tick: options.tick,
              },
              resolvedMap,
            ),
          );

          if (target.hp > 0) {
            target.vexedRemainingSec = Math.max(
              target.vexedRemainingSec,
              CASCADE_SPREAD_DURATION_SEC,
            );
            target.vexCascadeDepth = Math.max(target.vexCascadeDepth, nextDepth);
          }
        }
      }
    }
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
