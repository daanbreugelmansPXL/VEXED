import type { SimEvent } from '../core/events';
import { TOWER_DEFINITIONS, type TowerTypeId } from '../data/towers';
import type {
  BoardState,
  EnemyEntity,
  GridPoint,
  MapDefinition,
  ProjectileEntity,
  TargetingMode,
  TowerEntity,
} from '../state/types';
import {
  CONDUIT_DAMAGE_MULT,
  getActiveChemistryLinkForTower,
  grantChemistryVexCharge,
} from './chemistry';
import { applyEnemyDamage } from './damage';
import { OVERHEAT_DURATION_TICKS, OVER_VEX_FIRE_RATE_MULT } from './powers';
import { applyTowerMark } from './vex';

const RANGE_EPSILON = 1e-9;
const TICKS_PER_SEC = 60;

const IGNITE_OIL_RADIUS = 1.3;
const IGNITE_OIL_DAMAGE = 35;
const HELLFIRE_DPS = 22;
const HELLFIRE_DURATION_SEC = 3.0;

const PRISM_SHATTER_DAMAGE_RATIO = 0.55;
const CURSED_HARVEST_DAMAGE = 18;
const CURSED_HARVEST_JUMPS = 3;
const CURSED_HARVEST_RANGE = 1.5;

const VOLATILE_MIRE_BONUS_TARGETS = 2;
const VOLATILE_MIRE_RANGE = 1.8;

export function isEnemyTargetable(enemy: EnemyEntity): boolean {
  return !enemy.cloaked || enemy.revealedByTrueSight;
}

function compareByTargeting(
  a: EnemyEntity,
  b: EnemyEntity,
  tower: TowerEntity,
  targeting: TargetingMode,
): number {
  switch (targeting) {
    case 'FIRST':
      return b.distanceTraveled - a.distanceTraveled;
    case 'LAST':
      return a.distanceTraveled - b.distanceTraveled;
    case 'STRONG': {
      const ehpDiff = b.hp + b.shield - (a.hp + a.shield);
      return ehpDiff !== 0 ? ehpDiff : b.distanceTraveled - a.distanceTraveled;
    }
    case 'CLOSE': {
      const distA = Math.hypot(a.x - tower.gx, a.y - tower.gy);
      const distB = Math.hypot(b.x - tower.gx, b.y - tower.gy);
      return distA !== distB ? distA - distB : b.distanceTraveled - a.distanceTraveled;
    }
  }
}

export function selectTargetsInRange(
  enemies: readonly EnemyEntity[],
  tower: TowerEntity,
  range: number,
): EnemyEntity[] {
  const inRange = enemies.filter(
    (e) =>
      e.hp > 0 &&
      isEnemyTargetable(e) &&
      Math.hypot(e.x - tower.gx, e.y - tower.gy) <= range + RANGE_EPSILON,
  );
  inRange.sort((a, b) => compareByTargeting(a, b, tower, tower.targeting));
  return inRange;
}

export function selectTarget(
  enemies: readonly EnemyEntity[],
  tower: TowerEntity,
  range: number,
): EnemyEntity | null {
  const candidates = selectTargetsInRange(enemies, tower, range);
  return candidates[0] ?? null;
}

function pointToSegmentClosest(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): { dist: number; t: number } {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= RANGE_EPSILON) {
    return { dist: Math.hypot(px - ax, py - ay), t: 0 };
  }
  const rawT = ((px - ax) * dx + (py - ay) * dy) / lenSq;
  const t = Math.max(0, Math.min(1, rawT));
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return { dist: Math.hypot(px - cx, py - cy), t };
}

function updateTrueSightPass(board: BoardState): void {
  for (const enemy of board.enemies) {
    enemy.revealedByTrueSight = false;
  }

  for (const tower of board.towers) {
    if (tower.disabledTicks > 0 || tower.overheatTicks > 0) continue;
    const def = TOWER_DEFINITIONS[tower.type];
    const tsRadius = def.trueSightRadius;
    if (!tsRadius || tsRadius <= 0) continue;

    for (const enemy of board.enemies) {
      if (Math.hypot(enemy.x - tower.gx, enemy.y - tower.gy) <= tsRadius + RANGE_EPSILON) {
        enemy.revealedByTrueSight = true;
      }
    }
  }
}

function stepStatusEffectsPass(
  board: BoardState,
  map: MapDefinition,
  dt: number,
  tick: number,
): SimEvent[] {
  const events: SimEvent[] = [];
  const snapshot = [...board.enemies];

  for (const enemy of snapshot) {
    if (enemy.hp <= 0) continue;

    // Decrement Marks
    for (const key of Object.keys(enemy.marks) as TowerTypeId[]) {
      const rem = enemy.marks[key];
      if (rem === undefined) continue;
      const next = rem - dt;
      if (next <= 0) {
        delete enemy.marks[key];
      } else {
        enemy.marks[key] = next;
      }
    }

    if (enemy.vexedRemainingSec > 0) {
      enemy.vexedRemainingSec = Math.max(0, enemy.vexedRemainingSec - dt);
      if (enemy.vexedRemainingSec === 0) {
        enemy.vexCascadeDepth = 0;
      }
    }

    if (enemy.stunRemainingSec > 0) {
      enemy.stunRemainingSec = Math.max(0, enemy.stunRemainingSec - dt);
    }

    if (enemy.shackleRemainingSec > 0) {
      enemy.shackleRemainingSec = Math.max(0, enemy.shackleRemainingSec - dt);
    }

    if (enemy.drenchedRemainingSec > 0) {
      enemy.drenchedRemainingSec = Math.max(0, enemy.drenchedRemainingSec - dt);
      if (enemy.drenchedRemainingSec === 0) {
        enemy.drenchedSlowFactor = 0;
      }
    }

    if (enemy.scorchRemainingSec > 0 && enemy.scorchDps > 0) {
      events.push(
        ...applyEnemyDamage(
          board,
          enemy,
          enemy.scorchDps * dt,
          {
            pure: true,
            isDot: true,
            sourceTowerId: enemy.scorchSourceTowerId,
            tick,
          },
          map,
        ),
      );

      enemy.scorchRemainingSec = Math.max(0, enemy.scorchRemainingSec - dt);
      if (enemy.scorchRemainingSec === 0) {
        enemy.scorchDps = 0;
        enemy.scorchSourceTowerId = null;
      }
    }

    if (enemy.hp > 0 && enemy.hellfireRemainingSec > 0 && enemy.hellfireDps > 0) {
      events.push(
        ...applyEnemyDamage(
          board,
          enemy,
          enemy.hellfireDps * dt,
          {
            pure: true,
            isDot: true,
            sourceTowerId: enemy.hellfireSourceTowerId,
            tick,
          },
          map,
        ),
      );

      enemy.hellfireRemainingSec = Math.max(0, enemy.hellfireRemainingSec - dt);
      if (enemy.hellfireRemainingSec === 0) {
        enemy.hellfireDps = 0;
        enemy.hellfireSourceTowerId = null;
      }
    }
  }

  return events;
}

function triggerPrismShatter(
  board: BoardState,
  map: MapDefinition,
  railTower: TowerEntity,
  primaryTarget: EnemyEntity,
  tick: number,
): SimEvent[] {
  const linkInfo = getActiveChemistryLinkForTower(board, railTower.id, 'PRISM_SHATTER');
  if (!linkInfo) return [];

  const def = TOWER_DEFINITIONS.SHARD_RAIL;
  const candidates = board.enemies
    .filter(
      (e) =>
        e.hp > 0 &&
        e.id !== primaryTarget.id &&
        isEnemyTargetable(e) &&
        Math.hypot(e.x - railTower.gx, e.y - railTower.gy) <= def.range + RANGE_EPSILON,
    )
    .sort((a, b) => {
      const aPri = a.shield > 0 || a.cloaked ? 1 : 0;
      const bPri = b.shield > 0 || b.cloaked ? 1 : 0;
      if (aPri !== bPri) return bPri - aPri;
      const da = Math.hypot(a.x - railTower.gx, a.y - railTower.gy);
      const db = Math.hypot(b.x - railTower.gx, b.y - railTower.gy);
      return da - db;
    })
    .slice(0, 2);

  if (candidates.length === 0) return [];

  const mult = linkInfo.link.hasConduit ? CONDUIT_DAMAGE_MULT : 1.0;
  const shardDmg = def.damage * PRISM_SHATTER_DAMAGE_RATIO * mult;
  const forceVexCrit = railTower.overVexTicks > 0;
  const pts: GridPoint[] = candidates.map((c) => ({ x: c.x, y: c.y }));
  const events: SimEvent[] = [];

  for (const target of candidates) {
    if (target.hp <= 0) continue;
    events.push(...applyTowerMark(board, target, 'SHARD_RAIL', railTower.id, tick));
    events.push(
      ...applyEnemyDamage(
        board,
        target,
        shardDmg,
        { sourceTowerId: railTower.id, forceVexCrit, tick },
        map,
      ),
    );
  }

  grantChemistryVexCharge(board, linkInfo.link, tick);
  events.push({
    type: 'CHEMISTRY_PROC',
    boardIndex: board.boardIndex,
    kind: 'PRISM_SHATTER',
    linkId: linkInfo.link.id,
    origin: { x: railTower.gx, y: railTower.gy },
    points: pts,
    tick,
  });

  return events;
}

function triggerCursedHarvest(
  board: BoardState,
  map: MapDefinition,
  reaperTower: TowerEntity,
  vexedTargets: readonly EnemyEntity[],
  tick: number,
): SimEvent[] {
  if (vexedTargets.length === 0) return [];
  const linkInfo = getActiveChemistryLinkForTower(
    board,
    reaperTower.id,
    'CURSED_HARVEST',
  );
  if (!linkInfo) return [];

  // Start chain from first Vexed target (even if killed by cleave, start from its position)
  const anchor = vexedTargets[0]!;
  const chain: EnemyEntity[] = [];
  const usedIds = new Set<string>();

  if (anchor.hp > 0) {
    chain.push(anchor);
    usedIds.add(anchor.id);
  }

  let curX = anchor.x;
  let curY = anchor.y;

  while (chain.length < CURSED_HARVEST_JUMPS) {
    let nextBest: EnemyEntity | null = null;
    let bestDist = Infinity;

    for (const candidate of board.enemies) {
      if (candidate.hp <= 0 || usedIds.has(candidate.id)) continue;
      if (!isEnemyTargetable(candidate)) continue;
      const d = Math.hypot(candidate.x - curX, candidate.y - curY);
      if (d <= CURSED_HARVEST_RANGE + RANGE_EPSILON && d < bestDist) {
        bestDist = d;
        nextBest = candidate;
      }
    }

    if (!nextBest) break;
    chain.push(nextBest);
    usedIds.add(nextBest.id);
    curX = nextBest.x;
    curY = nextBest.y;
  }

  if (chain.length === 0) return [];

  const mult = linkInfo.link.hasConduit ? CONDUIT_DAMAGE_MULT : 1.0;
  const dmg = CURSED_HARVEST_DAMAGE * mult;
  const pts: GridPoint[] = chain.map((e) => ({ x: e.x, y: e.y }));
  const events: SimEvent[] = [];

  for (const target of chain) {
    if (target.hp <= 0) continue;
    events.push(
      ...applyTowerMark(board, target, 'HEX_CONDUIT', linkInfo.partner.id, tick),
    );
    events.push(
      ...applyEnemyDamage(
        board,
        target,
        dmg,
        { pure: true, sourceTowerId: linkInfo.partner.id, tick },
        map,
      ),
    );
  }

  grantChemistryVexCharge(board, linkInfo.link, tick);
  events.push({
    type: 'CHEMISTRY_PROC',
    boardIndex: board.boardIndex,
    kind: 'CURSED_HARVEST',
    linkId: linkInfo.link.id,
    origin: { x: linkInfo.partner.gx, y: linkInfo.partner.gy },
    points: pts,
    tick,
  });

  return events;
}

function fireTowerPass(
  board: BoardState,
  map: MapDefinition,
  tick: number,
): SimEvent[] {
  const events: SimEvent[] = [];

  for (const tower of board.towers) {
    if (tower.cooldownTicks > 0) {
      tower.cooldownTicks -= 1;
    }

    if (tower.overVexTicks > 0) {
      tower.overVexTicks -= 1;
      if (tower.overVexTicks === 0) {
        tower.overheatTicks = OVERHEAT_DURATION_TICKS;
        events.push({
          type: 'TOWER_OVERHEATED',
          boardIndex: board.boardIndex,
          towerId: tower.id,
          durationTicks: OVERHEAT_DURATION_TICKS,
          tick,
        });
        if (tower.disabledTicks > 0) {
          tower.disabledTicks -= 1;
        }
        continue;
      }
    }

    if (tower.disabledTicks > 0 || tower.overheatTicks > 0) {
      if (tower.disabledTicks > 0) tower.disabledTicks -= 1;
      if (tower.overheatTicks > 0) tower.overheatTicks -= 1;
      continue;
    }

    if (tower.cooldownTicks > 0) {
      continue;
    }

    const def = TOWER_DEFINITIONS[tower.type];
    const effectiveFireRate =
      tower.overVexTicks > 0 ? def.fireRate * OVER_VEX_FIRE_RATE_MULT : def.fireRate;
    const cooldown = Math.max(1, Math.round(TICKS_PER_SEC / effectiveFireRate));
    const forceVexCrit = tower.overVexTicks > 0;

    switch (def.kind) {
      case 'PROJECTILE_SPLASH': {
        const target = selectTarget(board.enemies, tower, def.range);
        if (!target) break;

        board.nextEntitySeq += 1;
        const proj: ProjectileEntity = {
          id: `proj-${board.boardIndex}-${board.nextEntitySeq}`,
          kind: 'SPLASH',
          sourceTowerId: tower.id,
          towerType: tower.type,
          x: tower.gx,
          y: tower.gy,
          prevX: tower.gx,
          prevY: tower.gy,
          vx: 0,
          vy: 0,
          speed: def.projectileSpeed ?? 8,
          damage: def.damage,
          forceVexCrit,
          targetEnemyId: target.id,
          targetX: target.x,
          targetY: target.y,
          splashRadius: def.splashRadius ?? 0.7,
          maxPierce: 0,
          hitRadius: 0,
          hitEnemyIds: [],
          distanceTraveled: 0,
          maxDistance: def.range + 2,
        };
        board.projectiles.push(proj);
        tower.cooldownTicks = cooldown;
        tower.lastFiredTick = tick;

        events.push({
          type: 'TOWER_FIRED',
          boardIndex: board.boardIndex,
          towerId: tower.id,
          towerType: tower.type,
          attackKind: def.kind,
          origin: { x: tower.gx, y: tower.gy },
          points: [{ x: target.x, y: target.y }],
          tick,
        });
        break;
      }

      case 'PIERCE_LINE': {
        const target = selectTarget(board.enemies, tower, def.range);
        if (!target) break;

        const dx = target.x - tower.gx;
        const dy = target.y - tower.gy;
        const len = Math.hypot(dx, dy);
        const ux = len > RANGE_EPSILON ? dx / len : 1;
        const uy = len > RANGE_EPSILON ? dy / len : 0;
        const speed = def.projectileSpeed ?? 16;

        board.nextEntitySeq += 1;
        const proj: ProjectileEntity = {
          id: `proj-${board.boardIndex}-${board.nextEntitySeq}`,
          kind: 'PIERCE_LINE',
          sourceTowerId: tower.id,
          towerType: tower.type,
          x: tower.gx,
          y: tower.gy,
          prevX: tower.gx,
          prevY: tower.gy,
          vx: ux * speed,
          vy: uy * speed,
          speed,
          damage: def.damage,
          forceVexCrit,
          targetEnemyId: null,
          targetX: tower.gx + ux * (def.range + 0.5),
          targetY: tower.gy + uy * (def.range + 0.5),
          splashRadius: 0,
          maxPierce: def.pierceCount ?? 2,
          hitRadius: def.pierceHitRadius ?? 0.42,
          hitEnemyIds: [],
          distanceTraveled: 0,
          maxDistance: def.range + 0.5,
        };
        board.projectiles.push(proj);
        tower.cooldownTicks = cooldown;
        tower.lastFiredTick = tick;

        events.push({
          type: 'TOWER_FIRED',
          boardIndex: board.boardIndex,
          towerId: tower.id,
          towerType: tower.type,
          attackKind: def.kind,
          origin: { x: tower.gx, y: tower.gy },
          points: [{ x: proj.targetX, y: proj.targetY }],
          tick,
        });

        events.push(...triggerPrismShatter(board, map, tower, target, tick));
        break;
      }

      case 'INSTANT_BEAM': {
        const target = selectTarget(board.enemies, tower, def.range);
        if (!target) break;

        const hitPt: GridPoint = { x: target.x, y: target.y };
        events.push(...applyTowerMark(board, target, tower.type, tower.id, tick));
        events.push(
          ...applyEnemyDamage(
            board,
            target,
            def.damage,
            { sourceTowerId: tower.id, forceVexCrit, tick },
            map,
          ),
        );
        tower.cooldownTicks = cooldown;
        tower.lastFiredTick = tick;

        events.push({
          type: 'TOWER_FIRED',
          boardIndex: board.boardIndex,
          towerId: tower.id,
          towerType: tower.type,
          attackKind: def.kind,
          origin: { x: tower.gx, y: tower.gy },
          points: [hitPt],
          tick,
        });
        break;
      }

      case 'MELEE_CLEAVE': {
        const maxTargets = def.maxTargets ?? 6;
        const targets = selectTargetsInRange(board.enemies, tower, def.range).slice(
          0,
          maxTargets,
        );
        if (targets.length === 0) break;

        const pts: GridPoint[] = targets.map((t) => ({ x: t.x, y: t.y }));
        const vexedHit: EnemyEntity[] = [];

        for (const target of targets) {
          events.push(...applyTowerMark(board, target, tower.type, tower.id, tick));
          if (target.vexedRemainingSec > 0) {
            vexedHit.push(target);
          }
          events.push(
            ...applyEnemyDamage(
              board,
              target,
              def.damage,
              { sourceTowerId: tower.id, forceVexCrit, tick },
              map,
            ),
          );
        }

        tower.cooldownTicks = cooldown;
        tower.lastFiredTick = tick;

        events.push({
          type: 'TOWER_FIRED',
          boardIndex: board.boardIndex,
          towerId: tower.id,
          towerType: tower.type,
          attackKind: def.kind,
          origin: { x: tower.gx, y: tower.gy },
          points: pts,
          cleaveRadius: def.range,
          tick,
        });

        events.push(...triggerCursedHarvest(board, map, tower, vexedHit, tick));
        break;
      }

      case 'CHAIN_LIGHTNING': {
        const primary = selectTarget(board.enemies, tower, def.range);
        if (!primary) break;

        const mireLink = getActiveChemistryLinkForTower(
          board,
          tower.id,
          'VOLATILE_MIRE',
        );
        let hasDrenched = primary.drenchedRemainingSec > 0;
        let maxChain =
          mireLink && hasDrenched
            ? (def.chainTargets ?? 3) + VOLATILE_MIRE_BONUS_TARGETS
            : (def.chainTargets ?? 3);
        let chainRange =
          mireLink && hasDrenched ? VOLATILE_MIRE_RANGE : (def.chainRange ?? 1.5);
        const falloff = def.chainFalloff ?? 0.15;

        const chain: EnemyEntity[] = [primary];
        const usedIds = new Set<string>([primary.id]);

        let current = primary;
        while (chain.length < maxChain) {
          let nextBest: EnemyEntity | null = null;
          let bestDist = Infinity;

          for (const candidate of board.enemies) {
            if (candidate.hp <= 0 || usedIds.has(candidate.id)) continue;
            if (!isEnemyTargetable(candidate)) continue;

            const d = Math.hypot(candidate.x - current.x, candidate.y - current.y);
            if (d <= chainRange + RANGE_EPSILON) {
              if (
                d < bestDist - RANGE_EPSILON ||
                (Math.abs(d - bestDist) <= RANGE_EPSILON &&
                  nextBest &&
                  candidate.distanceTraveled > nextBest.distanceTraveled)
              ) {
                bestDist = d;
                nextBest = candidate;
              }
            }
          }

          if (!nextBest) break;
          chain.push(nextBest);
          usedIds.add(nextBest.id);
          current = nextBest;

          if (mireLink && !hasDrenched && nextBest.drenchedRemainingSec > 0) {
            hasDrenched = true;
            maxChain = (def.chainTargets ?? 3) + VOLATILE_MIRE_BONUS_TARGETS;
            chainRange = VOLATILE_MIRE_RANGE;
          }
        }

        const pts: GridPoint[] = chain.map((e) => ({ x: e.x, y: e.y }));
        for (let i = 0; i < chain.length; i += 1) {
          const target = chain[i]!;
          if (target.hp <= 0) continue;
          events.push(...applyTowerMark(board, target, tower.type, tower.id, tick));
          const dmg = def.damage * Math.pow(1 - falloff, i);
          events.push(
            ...applyEnemyDamage(
              board,
              target,
              dmg,
              { sourceTowerId: tower.id, forceVexCrit, tick },
              map,
            ),
          );
        }

        tower.cooldownTicks = cooldown;
        tower.lastFiredTick = tick;

        events.push({
          type: 'TOWER_FIRED',
          boardIndex: board.boardIndex,
          towerId: tower.id,
          towerType: tower.type,
          attackKind: def.kind,
          origin: { x: tower.gx, y: tower.gy },
          points: pts,
          tick,
        });

        if (mireLink && hasDrenched) {
          grantChemistryVexCharge(board, mireLink.link, tick);
          events.push({
            type: 'CHEMISTRY_PROC',
            boardIndex: board.boardIndex,
            kind: 'VOLATILE_MIRE',
            linkId: mireLink.link.id,
            origin: { x: tower.gx, y: tower.gy },
            points: pts,
            tick,
          });
        }
        break;
      }
    }
  }

  return events;
}

function stepProjectilesPass(
  board: BoardState,
  map: MapDefinition,
  dt: number,
  tick: number,
): SimEvent[] {
  if (board.projectiles.length === 0) return [];
  const events: SimEvent[] = [];
  const remainingProjectiles: ProjectileEntity[] = [];

  for (const proj of board.projectiles) {
    proj.prevX = proj.x;
    proj.prevY = proj.y;

    if (proj.kind === 'SPLASH') {
      if (proj.targetEnemyId) {
        const tracked = board.enemies.find((e) => e.id === proj.targetEnemyId);
        if (tracked && tracked.hp > 0) {
          proj.targetX = tracked.x;
          proj.targetY = tracked.y;
        }
      }

      const dx = proj.targetX - proj.x;
      const dy = proj.targetY - proj.y;
      const dist = Math.hypot(dx, dy);
      const step = proj.speed * dt;

      if (dist <= step + RANGE_EPSILON) {
        proj.x = proj.targetX;
        proj.y = proj.targetY;

        const def = TOWER_DEFINITIONS[proj.towerType];
        const hitTargets = board.enemies.filter(
          (e) =>
            e.hp > 0 &&
            (isEnemyTargetable(e) || e.id === proj.targetEnemyId) &&
            Math.hypot(e.x - proj.x, e.y - proj.y) <= proj.splashRadius + RANGE_EPSILON,
        );

        const igniteLink =
          proj.towerType === 'CINDER_SPIRE'
            ? getActiveChemistryLinkForTower(board, proj.sourceTowerId, 'IGNITE_OIL')
            : null;
        const drenchedHit = igniteLink
          ? hitTargets.find((e) => e.drenchedRemainingSec > 0)
          : undefined;

        for (const enemy of hitTargets) {
          if (enemy.hp <= 0) continue;
          events.push(
            ...applyTowerMark(board, enemy, proj.towerType, proj.sourceTowerId, tick),
          );
          events.push(
            ...applyEnemyDamage(
              board,
              enemy,
              proj.damage,
              {
                sourceTowerId: proj.sourceTowerId,
                forceVexCrit: proj.forceVexCrit,
                tick,
              },
              map,
            ),
          );

          if (enemy.hp > 0) {
            if (def.scorchDps && def.scorchDurationSec) {
              enemy.scorchDps = def.scorchDps;
              enemy.scorchRemainingSec = def.scorchDurationSec;
              enemy.scorchSourceTowerId = proj.sourceTowerId;
            }
            if (def.slowFactor && def.slowDurationSec) {
              enemy.drenchedSlowFactor = Math.max(
                enemy.drenchedSlowFactor,
                def.slowFactor,
              );
              enemy.drenchedRemainingSec = Math.max(
                enemy.drenchedRemainingSec,
                def.slowDurationSec,
              );
            }
          }
        }

        // IGNITE_OIL Chemistry Proc
        if (igniteLink && drenchedHit) {
          const cx = drenchedHit.x;
          const cy = drenchedHit.y;
          const oilMult = igniteLink.link.hasConduit ? CONDUIT_DAMAGE_MULT : 1.0;
          const oilDmg = IGNITE_OIL_DAMAGE * oilMult;

          const oilTargets = board.enemies.filter(
            (e) =>
              e.hp > 0 &&
              isEnemyTargetable(e) &&
              Math.hypot(e.x - cx, e.y - cy) <= IGNITE_OIL_RADIUS + RANGE_EPSILON,
          );

          for (const target of oilTargets) {
            if (target.hp <= 0) continue;
            target.drenchedRemainingSec = 0;
            target.drenchedSlowFactor = 0;

            events.push(
              ...applyEnemyDamage(
                board,
                target,
                oilDmg,
                {
                  sourceTowerId: proj.sourceTowerId,
                  forceVexCrit: proj.forceVexCrit,
                  tick,
                },
                map,
              ),
            );

            if (target.hp > 0) {
              target.hellfireDps = HELLFIRE_DPS;
              target.hellfireRemainingSec = HELLFIRE_DURATION_SEC;
              target.hellfireSourceTowerId = proj.sourceTowerId;
            }
          }

          grantChemistryVexCharge(board, igniteLink.link, tick);
          events.push({
            type: 'CHEMISTRY_PROC',
            boardIndex: board.boardIndex,
            kind: 'IGNITE_OIL',
            linkId: igniteLink.link.id,
            origin: { x: cx, y: cy },
            points: oilTargets.map((t) => ({ x: t.x, y: t.y })),
            radius: IGNITE_OIL_RADIUS,
            tick,
          });
        }

        events.push({
          type: 'SPLASH_IMPACT',
          boardIndex: board.boardIndex,
          towerType: proj.towerType,
          x: proj.x,
          y: proj.y,
          radius: proj.splashRadius,
          tick,
        });
        continue;
      }

      proj.x += (dx / dist) * step;
      proj.y += (dy / dist) * step;
      remainingProjectiles.push(proj);
      continue;
    }

    // PIERCE_LINE
    const stepDist = proj.speed * dt;
    proj.x += proj.vx * dt;
    proj.y += proj.vy * dt;
    proj.distanceTraveled += stepDist;

    const alreadyHit = new Set(proj.hitEnemyIds);
    const hits: Array<{ enemy: EnemyEntity; t: number }> = [];

    for (const enemy of board.enemies) {
      if (enemy.hp <= 0 || alreadyHit.has(enemy.id)) continue;
      if (!isEnemyTargetable(enemy)) continue;

      const { dist, t } = pointToSegmentClosest(
        enemy.x,
        enemy.y,
        proj.prevX,
        proj.prevY,
        proj.x,
        proj.y,
      );
      if (dist <= proj.hitRadius + RANGE_EPSILON) {
        hits.push({ enemy, t });
      }
    }

    hits.sort((a, b) => a.t - b.t);

    for (const hit of hits) {
      if (proj.hitEnemyIds.length >= proj.maxPierce) break;
      proj.hitEnemyIds.push(hit.enemy.id);
      events.push(
        ...applyTowerMark(
          board,
          hit.enemy,
          proj.towerType,
          proj.sourceTowerId,
          tick,
        ),
      );
      events.push(
        ...applyEnemyDamage(
          board,
          hit.enemy,
          proj.damage,
          {
            sourceTowerId: proj.sourceTowerId,
            forceVexCrit: proj.forceVexCrit,
            tick,
          },
          map,
        ),
      );
    }

    if (
      proj.hitEnemyIds.length < proj.maxPierce &&
      proj.distanceTraveled < proj.maxDistance - RANGE_EPSILON
    ) {
      remainingProjectiles.push(proj);
    }
  }

  board.projectiles = remainingProjectiles;
  return events;
}

export function stepBoardCombat(
  board: BoardState,
  map: MapDefinition,
  dt: number,
  tick: number,
): SimEvent[] {
  if (board.status !== 'PLAYING') {
    return [];
  }

  updateTrueSightPass(board);

  const events: SimEvent[] = [];
  events.push(...stepStatusEffectsPass(board, map, dt, tick));
  events.push(...fireTowerPass(board, map, tick));
  events.push(...stepProjectilesPass(board, map, dt, tick));
  return events;
}
