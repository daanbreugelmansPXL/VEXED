import type { SimEvent } from '../core/events';
import { ENEMY_DEFINITIONS } from '../data/enemies';
import { getMapById } from '../data/maps';
import type { BoardState, EnemyEntity, MapDefinition } from '../state/types';
import {
  FRACTURED_GREED_DMG_MULT,
  FRACTURED_GREED_VEX_KILL_CASH,
} from './contracts';
import { isTowerOperational } from './chemistry';
import {
  LANTERN_TITHE_VEX_BONUS,
  getLanternAuraRadius,
  getTowerAuraStatus,
} from './upgrades';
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
  allowDotVexCrit?: boolean;
  isBurnDamage?: boolean;
  forceVexCrit?: boolean;
  noVexCrit?: boolean;
  skipFracturedGreedPenalty?: boolean;
  skipAegisBreak?: boolean;
  tick: number;
}

const BOSS_THRESHOLD_SPAWN_COUNT = 4;
const BOSS_TOWER_DISABLE_TICKS = 180; // 3.0s at 60Hz

const WILDFIRE_RADIUS = 1.6;
const WILDFIRE_MAX_TARGETS = 2;
const AEGIS_BREAK_RADIUS = 1.4;
const AEGIS_BREAK_SHIELD_RATIO = 0.4;
const AEGIS_BREAK_STUN_SEC = 1.0;

/**
 * Shared enemy damage pipeline:
 * 1. Contract & Drenched damage modifiers + VEXED crit multiplier
 * 2. Shield absorbs first (scaled by shieldMultiplier)
 * 3. Remaining damage passes through shredded Armor (unless pure: true) into HP
 * 4. Evaluates Aegis Breaker, Enrage, Boss thresholds, Wildfire, Death & Vex Cascade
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

  const sourceTower = options.sourceTowerId
    ? board.towers.find((t) => t.id === options.sourceTowerId)
    : undefined;

  let modifiedAmount = rawAmount;

  if (
    board.activeContract?.id === 'FRACTURED_GREED' &&
    options.sourceTowerId &&
    !options.skipFracturedGreedPenalty
  ) {
    modifiedAmount *= FRACTURED_GREED_DMG_MULT;
  }

  if (enemy.drenchedRemainingSec > 0 && enemy.drenchedDamageAmp > 0) {
    modifiedAmount *= 1 + enemy.drenchedDamageAmp;
  }

  const isVexCrit =
    !options.noVexCrit &&
    (!options.isDot || Boolean(options.allowDotVexCrit)) &&
    (enemy.vexedRemainingSec > 0 || Boolean(options.forceVexCrit));

  const critMult = VEX_CRIT_MULTIPLIER + (enemy.revealedCritAmp > 0 ? enemy.revealedCritAmp : 0);
  const effectiveAmount = isVexCrit ? modifiedAmount * critMult : modifiedAmount;

  const shieldBefore = enemy.shield;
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
    const shred =
      enemy.armorShredRemainingSec > 0 ? enemy.armorShredAmount : 0;
    const effectiveArmor = Math.max(0, enemy.armor - shred);
    hpDamage = options.pure ? remainingRaw : remainingRaw * (1 - effectiveArmor);
    enemy.hp = Math.max(0, enemy.hp - hpDamage);
  }

  const hitX = enemy.x;
  const hitY = enemy.y;

  events.push({
    type: 'ENEMY_DAMAGED',
    boardIndex: board.boardIndex,
    enemyId: enemy.id,
    x: hitX,
    y: hitY,
    shieldDamage,
    hpDamage,
    isVexCrit,
    tick: options.tick,
  });

  const totalDealt = shieldDamage + hpDamage;
  board.stats.totalDamageDealt += totalDealt;

  if (sourceTower) {
    sourceTower.totalDamageDealt += totalDealt;
    if (options.isBurnDamage && sourceTower.type === 'CINDER_SPIRE') {
      sourceTower.evoProgress += totalDealt;
    }
  }

  // SHARD_RAIL B2: Aegis Breaker when breaking shield from >0 to 0
  if (
    !options.skipAegisBreak &&
    shieldBefore > 0 &&
    enemy.shield <= 0 &&
    sourceTower?.type === 'SHARD_RAIL' &&
    sourceTower.pathB >= 2
  ) {
    const breakX = enemy.x;
    const breakY = enemy.y;
    const breakDmg = enemy.maxShield * AEGIS_BREAK_SHIELD_RATIO;

    if (enemy.hp > 0) {
      enemy.stunRemainingSec = Math.max(enemy.stunRemainingSec, AEGIS_BREAK_STUN_SEC);
    }

    events.push({
      type: 'GROUND_PULSE',
      boardIndex: board.boardIndex,
      kind: 'AEGIS_BREAK',
      x: breakX,
      y: breakY,
      radius: AEGIS_BREAK_RADIUS,
      colorHex: '#00F5D4',
      tick: options.tick,
    });

    if (breakDmg > 0) {
      const aoeTargets = board.enemies.filter(
        (other) =>
          other.hp > 0 &&
          other.id !== enemy.id &&
          Math.hypot(other.x - breakX, other.y - breakY) <=
            AEGIS_BREAK_RADIUS + 1e-9,
      );
      for (const other of aoeTargets) {
        if (other.hp <= 0) continue;
        events.push(
          ...applyEnemyDamage(
            board,
            other,
            breakDmg,
            {
              pure: true,
              noVexCrit: true,
              skipAegisBreak: true,
              sourceTowerId: sourceTower.id,
              tick: options.tick,
            },
            resolvedMap,
          ),
        );
      }
    }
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

  // Death, Bounty, Upgrades & VEXED Death Cascade resolution
  if (enemy.hp <= 0) {
    const wasVexed = enemy.vexedRemainingSec > 0;
    const wasDrenched = enemy.drenchedRemainingSec > 0;
    const wasScorched = enemy.scorchRemainingSec > 0;
    const scorchDps = enemy.scorchDps;
    const scorchSourceId = enemy.scorchSourceTowerId;
    const scorchCanCrit = enemy.scorchCanVexCrit;
    const drenchedBonusCash = enemy.drenchedBonusCash;
    const drenchedVexSpreadBonus = enemy.drenchedVexSpreadBonus;
    const riftDynamoMarked = enemy.riftDynamoMarked;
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
      if (sourceTower.type === 'BONE_REAPER') {
        sourceTower.evoProgress = sourceTower.kills;
      } else if (sourceTower.type === 'SHARD_RAIL' && wasVexed) {
        sourceTower.evoProgress += 1;
      }
    }

    board.cash += enemy.bounty;
    if (wasDrenched && drenchedBonusCash > 0) {
      board.cash += drenchedBonusCash;
    }
    if (wasVexed && board.activeContract?.id === 'FRACTURED_GREED') {
      board.cash += FRACTURED_GREED_VEX_KILL_CASH;
    }

    const vexBefore = board.vex;
    if (enemy.killVexBonus > 0) {
      board.vex = Math.min(board.maxVex, board.vex + enemy.killVexBonus);
    }

    if (wasVexed) {
      let killVex = sourceTower?.onConduit
        ? VEX_KILL_CONDUIT_CHARGE
        : VEX_KILL_CHARGE;

      if (sourceTower && getTowerAuraStatus(board, sourceTower).hasRadiantVexBonus) {
        killVex *= LANTERN_TITHE_VEX_BONUS;
      }
      if (riftDynamoMarked) {
        killVex *= 2.0;
      }

      board.vex = Math.min(board.maxVex, board.vex + killVex);

      // Lantern Ward Evo (+1 per Vexed kill inside aura) & Hex Conduit B1/B2 within 3.0t
      for (const tower of board.towers) {
        if (!isTowerOperational(tower)) continue;
        const dist = Math.hypot(tower.gx - deathX, tower.gy - deathY);

        if (
          tower.type === 'LANTERN_WARD' &&
          dist <= getLanternAuraRadius(tower) + 1e-9
        ) {
          tower.evoProgress += 1;
        }

        if (tower.type === 'HEX_CONDUIT' && dist <= 3.0 + 1e-9) {
          if (tower.pathB >= 1) {
            tower.siphonKillCounter += 1;
            if (tower.siphonKillCounter % 5 === 0) {
              board.cash += 12;
            }
          }
          if (tower.pathB >= 2) {
            if (board.powerCooldowns.OVER_VEX > 0) {
              board.powerCooldowns.OVER_VEX = Math.max(
                0,
                board.powerCooldowns.OVER_VEX - 24,
              );
            }
            if (board.powerCooldowns.RIFT_SHACKLE > 0) {
              board.powerCooldowns.RIFT_SHACKLE = Math.max(
                0,
                board.powerCooldowns.RIFT_SHACKLE - 24,
              );
            }
            if (board.powerCooldowns.CATACLYSM > 0) {
              board.powerCooldowns.CATACLYSM = Math.max(
                0,
                board.powerCooldowns.CATACLYSM - 24,
              );
            }
          }
        }
      }
    }
    const vexGain = board.vex - vexBefore;

    board.stats.totalKills += 1;
    if (wasVexed) {
      board.stats.vexedKills += 1;
    }

    events.push({
      type: 'ENEMY_KILLED',
      boardIndex: board.boardIndex,
      enemyId: enemy.id,
      enemyType: enemy.type,
      x: deathX,
      y: deathY,
      bounty: enemy.bounty,
      vexGain,
      tick: options.tick,
    });

    // CINDER_SPIRE B1 Wildfire: spread Scorch on scorched death
    if (wasScorched && scorchSourceId) {
      const scorchTower = board.towers.find((t) => t.id === scorchSourceId);
      if (scorchTower && scorchTower.pathB >= 1) {
        const spreadTargets = board.enemies
          .filter(
            (other) =>
              other.hp > 0 &&
              Math.hypot(other.x - deathX, other.y - deathY) <=
                WILDFIRE_RADIUS + 1e-9,
          )
          .sort((a, b) => {
            const da = Math.hypot(a.x - deathX, a.y - deathY);
            const db = Math.hypot(b.x - deathX, b.y - deathY);
            return da - db;
          })
          .slice(0, WILDFIRE_MAX_TARGETS);

        for (const target of spreadTargets) {
          target.scorchDps = Math.max(target.scorchDps, scorchDps);
          target.scorchRemainingSec = Math.max(target.scorchRemainingSec, 3.0);
          target.scorchSourceTowerId = scorchSourceId;
          target.scorchCanVexCrit = target.scorchCanVexCrit || scorchCanCrit;
        }
      }
    }

    if (wasVexed && deathDepth < CASCADE_MAX_DEPTH) {
      const cascadeRadius =
        CASCADE_RADIUS + (wasDrenched ? drenchedVexSpreadBonus : 0);

      const nearby = board.enemies
        .filter(
          (other) =>
            other.hp > 0 &&
            Math.hypot(other.x - deathX, other.y - deathY) <=
              cascadeRadius + 1e-9,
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
          radius: cascadeRadius,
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
                skipFracturedGreedPenalty: true,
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
