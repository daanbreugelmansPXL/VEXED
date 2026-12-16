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
import { getEffectiveSpeed, samplePathAtDistance } from './pathing';
import { OVERHEAT_DURATION_TICKS } from './powers';
import {
  getEffectiveFireRate,
  getEffectiveTowerRange,
  getTowerAuraStatus,
} from './upgrades';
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

const CALDERA_PULSE_COOLDOWN_TICKS = 6 * 60;
const CALDERA_PULSE_RADIUS = 2.8;
const PHAROS_PULSE_COOLDOWN_TICKS = 5 * 60;
const PHAROS_PULSE_RADIUS = 3.2;

export function isEnemyTargetable(
  enemy: EnemyEntity,
  canSeeCloaked = false,
): boolean {
  return !enemy.cloaked || enemy.revealedByTrueSight || canSeeCloaked;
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
  canSeeCloaked = false,
): EnemyEntity[] {
  const inRange = enemies.filter(
    (e) =>
      e.hp > 0 &&
      isEnemyTargetable(e, canSeeCloaked) &&
      Math.hypot(e.x - tower.gx, e.y - tower.gy) <= range + RANGE_EPSILON,
  );
  inRange.sort((a, b) => compareByTargeting(a, b, tower, tower.targeting));
  return inRange;
}

export function selectTarget(
  enemies: readonly EnemyEntity[],
  tower: TowerEntity,
  range: number,
  canSeeCloaked = false,
): EnemyEntity | null {
  const candidates = selectTargetsInRange(enemies, tower, range, canSeeCloaked);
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

function applyDrenchedFromTarTower(
  enemy: EnemyEntity,
  tarTower: TowerEntity | undefined,
): void {
  const slowFactor = tarTower && tarTower.pathA >= 1 ? 0.45 : 0.3;
  const slowDuration = tarTower && tarTower.pathA >= 1 ? 4.5 : 3.5;

  enemy.drenchedSlowFactor = Math.max(enemy.drenchedSlowFactor, slowFactor);
  enemy.drenchedRemainingSec = Math.max(enemy.drenchedRemainingSec, slowDuration);

  if (tarTower) {
    if (tarTower.pathB >= 1) {
      enemy.drenchedDamageAmp = Math.max(enemy.drenchedDamageAmp, 0.2);
    }
    if (tarTower.pathB >= 2) {
      enemy.drenchedBonusCash = Math.max(enemy.drenchedBonusCash, 2);
      enemy.drenchedVexSpreadBonus = Math.max(enemy.drenchedVexSpreadBonus, 0.6);
    }
    if (!enemy.slowedByTowerIds.includes(tarTower.id)) {
      enemy.slowedByTowerIds.push(tarTower.id);
      tarTower.evoProgress += 1;
    }
  }
}

function spawnTarPoolZone(
  board: BoardState,
  tarTower: TowerEntity,
  x: number,
  y: number,
): void {
  const existing = board.zones.filter(
    (z) => z.kind === 'TAR_POOL' && z.sourceTowerId === tarTower.id,
  );
  if (existing.length >= 2 && existing[0]) {
    const oldestIdx = board.zones.indexOf(existing[0]);
    if (oldestIdx !== -1) {
      board.zones.splice(oldestIdx, 1);
    }
  }

  board.nextEntitySeq += 1;
  board.zones.push({
    id: `zone-${board.boardIndex}-${board.nextEntitySeq}`,
    kind: 'TAR_POOL',
    sourceTowerId: tarTower.id,
    x,
    y,
    radius: 1.2,
    remainingSec: 5.0,
    dps: 0,
    slowFactor: 0.45,
  });
}

function hasEvolvedTarPartner(
  board: BoardState,
  link: { towerAId: string; towerBId: string },
): boolean {
  const a = board.towers.find((t) => t.id === link.towerAId);
  const b = board.towers.find((t) => t.id === link.towerBId);
  return Boolean(
    (a?.type === 'TAR_CENSER' && a.evolved) ||
      (b?.type === 'TAR_CENSER' && b.evolved),
  );
}

function updateTrueSightPass(board: BoardState, tick: number): SimEvent[] {
  const events: SimEvent[] = [];

  for (const enemy of board.enemies) {
    enemy.revealedByTrueSight = false;
  }

  for (const tower of board.towers) {
    if (tower.disabledTicks > 0 || tower.overheatTicks > 0) continue;
    const def = TOWER_DEFINITIONS[tower.type];
    const tsRadius = def.trueSightRadius;
    if (!tsRadius || tsRadius <= 0) continue;

    for (const enemy of board.enemies) {
      if (
        Math.hypot(enemy.x - tower.gx, enemy.y - tower.gy) <=
        tsRadius + RANGE_EPSILON
      ) {
        const wasCloaked = enemy.cloaked;
        enemy.revealedByTrueSight = true;

        if (wasCloaked && !enemy.uncloakedByTowerIds.includes(tower.id)) {
          enemy.uncloakedByTowerIds.push(tower.id);
          tower.evoProgress += 3;
        }

        if (tower.pathA >= 1) {
          enemy.revealedCritAmp = Math.max(enemy.revealedCritAmp, 0.35);
          if (enemy.cloaked) {
            enemy.cloaked = false;
            events.push({
              type: 'ENEMY_UNCLOAKED',
              boardIndex: board.boardIndex,
              enemyId: enemy.id,
              tick,
            });
          }
          enemy.permanentlyUncloaked = true;
        }
      }
    }
  }

  return events;
}

function stepGroundZonesPass(
  board: BoardState,
  map: MapDefinition,
  dt: number,
  tick: number,
): SimEvent[] {
  for (const enemy of board.enemies) {
    enemy.inTarPool = false;
  }

  if (board.zones.length === 0) return [];

  const events: SimEvent[] = [];
  const activeZones = [];

  for (const zone of board.zones) {
    if (zone.kind === 'TAR_POOL') {
      const tarTower = board.towers.find((t) => t.id === zone.sourceTowerId);
      for (const enemy of board.enemies) {
        if (enemy.hp <= 0) continue;
        if (
          Math.hypot(enemy.x - zone.x, enemy.y - zone.y) <=
          zone.radius + RANGE_EPSILON
        ) {
          enemy.inTarPool = true;
          applyDrenchedFromTarTower(enemy, tarTower);
        }
      }
    } else if (zone.dps > 0) {
      const snapshot = [...board.enemies];
      for (const enemy of snapshot) {
        if (enemy.hp <= 0) continue;
        if (
          Math.hypot(enemy.x - zone.x, enemy.y - zone.y) <=
          zone.radius + RANGE_EPSILON
        ) {
          events.push(
            ...applyEnemyDamage(
              board,
              enemy,
              zone.dps * dt,
              {
                pure: true,
                isDot: true,
                isBurnDamage: zone.kind === 'SLAG_FIRE',
                sourceTowerId: zone.sourceTowerId,
                tick,
              },
              map,
            ),
          );
        }
      }
    }

    zone.remainingSec = Math.max(0, zone.remainingSec - dt);
    if (zone.remainingSec > 0) {
      activeZones.push(zone);
    }
  }

  board.zones = activeZones;
  return events;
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

    if (enemy.armorShredRemainingSec > 0) {
      enemy.armorShredRemainingSec = Math.max(0, enemy.armorShredRemainingSec - dt);
      if (enemy.armorShredRemainingSec === 0) {
        enemy.armorShredAmount = 0;
      }
    }

    if (enemy.drenchedRemainingSec > 0) {
      enemy.drenchedRemainingSec = Math.max(0, enemy.drenchedRemainingSec - dt);
      if (enemy.drenchedRemainingSec === 0) {
        enemy.drenchedSlowFactor = 0;
        enemy.drenchedDamageAmp = 0;
        enemy.drenchedBonusCash = 0;
        enemy.drenchedVexSpreadBonus = 0;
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
            allowDotVexCrit: enemy.scorchCanVexCrit,
            isBurnDamage: true,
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
        enemy.scorchCanVexCrit = false;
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
            isBurnDamage: true,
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

    if (enemy.hp > 0 && enemy.ruptureRemainingSec > 0 && enemy.ruptureBaseDps > 0) {
      if (enemy.stunRemainingSec <= 0) {
        const isMovingFaster =
          enemy.ruptureDoubleOnFast && getEffectiveSpeed(enemy) > enemy.baseSpeed;
        const dps = isMovingFaster
          ? enemy.ruptureBaseDps * 2
          : enemy.ruptureBaseDps;

        events.push(
          ...applyEnemyDamage(
            board,
            enemy,
            dps * dt,
            {
              pure: true,
              isDot: true,
              sourceTowerId: enemy.ruptureSourceTowerId,
              tick,
            },
            map,
          ),
        );
      }

      enemy.ruptureRemainingSec = Math.max(0, enemy.ruptureRemainingSec - dt);
      if (enemy.ruptureRemainingSec === 0) {
        enemy.ruptureBaseDps = 0;
        enemy.ruptureDoubleOnFast = false;
        enemy.ruptureSourceTowerId = null;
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
  canSeeCloaked: boolean,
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
        isEnemyTargetable(e, canSeeCloaked) &&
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
        {
          sourceTowerId: railTower.id,
          forceVexCrit,
          shieldMultiplier: railTower.pathB >= 1 ? 2.0 : 1.0,
          tick,
        },
        map,
      ),
    );
  }

  grantChemistryVexCharge(board, linkInfo.link, tick);
  board.stats.chemistryProcs += 1;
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

  const anchor = vexedTargets[0]!;
  const chain: EnemyEntity[] = [];
  const usedIds = new Set<string>();

  if (anchor.hp > 0) {
    chain.push(anchor);
    usedIds.add(anchor.id);
  }

  let curX = anchor.x;
  let curY = anchor.y;
  const partnerCanSee = getTowerAuraStatus(board, linkInfo.partner).sharesTrueSight;

  while (chain.length < CURSED_HARVEST_JUMPS) {
    let nextBest: EnemyEntity | null = null;
    let bestDist = Infinity;

    for (const candidate of board.enemies) {
      if (candidate.hp <= 0 || usedIds.has(candidate.id)) continue;
      if (!isEnemyTargetable(candidate, partnerCanSee)) continue;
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
  board.stats.chemistryProcs += 1;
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

function stepTowerEvoPulses(
  board: BoardState,
  tower: TowerEntity,
  tick: number,
): SimEvent[] {
  if (!tower.evolved) return [];
  const events: SimEvent[] = [];

  if (tower.type === 'TAR_CENSER') {
    if (tower.evoPulseCooldownTicks > 0) {
      tower.evoPulseCooldownTicks -= 1;
    }
    if (tower.evoPulseCooldownTicks <= 0) {
      tower.evoPulseCooldownTicks = CALDERA_PULSE_COOLDOWN_TICKS;
      for (const enemy of board.enemies) {
        if (enemy.hp <= 0) continue;
        if (
          Math.hypot(enemy.x - tower.gx, enemy.y - tower.gy) <=
          CALDERA_PULSE_RADIUS + RANGE_EPSILON
        ) {
          applyDrenchedFromTarTower(enemy, tower);
        }
      }
      events.push({
        type: 'GROUND_PULSE',
        boardIndex: board.boardIndex,
        kind: 'CALDERA',
        x: tower.gx,
        y: tower.gy,
        radius: CALDERA_PULSE_RADIUS,
        colorHex: '#6C757D',
        tick,
      });
    }
  } else if (tower.type === 'LANTERN_WARD') {
    if (tower.evoPulseCooldownTicks > 0) {
      tower.evoPulseCooldownTicks -= 1;
    }
    if (tower.evoPulseCooldownTicks <= 0) {
      tower.evoPulseCooldownTicks = PHAROS_PULSE_COOLDOWN_TICKS;
      for (const enemy of board.enemies) {
        if (enemy.hp <= 0 || enemy.shield <= 0) continue;
        if (
          Math.hypot(enemy.x - tower.gx, enemy.y - tower.gy) <=
          PHAROS_PULSE_RADIUS + RANGE_EPSILON
        ) {
          enemy.shield = Math.max(0, enemy.shield - enemy.maxShield * 0.2);
        }
      }
      events.push({
        type: 'GROUND_PULSE',
        boardIndex: board.boardIndex,
        kind: 'PHAROS',
        x: tower.gx,
        y: tower.gy,
        radius: PHAROS_PULSE_RADIUS,
        colorHex: '#72EFDD',
        tick,
      });
    }
  }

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

    events.push(...stepTowerEvoPulses(board, tower, tick));

    if (tower.cooldownTicks > 0) {
      continue;
    }

    const def = TOWER_DEFINITIONS[tower.type];
    const effectiveFireRate = getEffectiveFireRate(board, tower);
    const effectiveRange = getEffectiveTowerRange(tower);
    const cooldown = Math.max(1, Math.round(TICKS_PER_SEC / effectiveFireRate));
    const forceVexCrit = tower.overVexTicks > 0;
    const canSeeCloaked =
      tower.type === 'LANTERN_WARD' ||
      getTowerAuraStatus(board, tower).sharesTrueSight;

    switch (def.kind) {
      case 'PROJECTILE_SPLASH': {
        const target = selectTarget(
          board.enemies,
          tower,
          effectiveRange,
          canSeeCloaked,
        );
        if (!target) break;

        tower.shotCount += 1;
        const isSlagShot =
          tower.type === 'CINDER_SPIRE' &&
          tower.pathA >= 2 &&
          tower.shotCount % 3 === 0;

        const dmg = isSlagShot ? def.damage * 2.2 : def.damage;
        const splashRadius = isSlagShot ? 1.3 : (def.splashRadius ?? 0.7);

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
          damage: dmg,
          forceVexCrit,
          targetEnemyId: target.id,
          targetX: target.x,
          targetY: target.y,
          splashRadius,
          spawnsSlagZone: isSlagShot,
          maxPierce: 0,
          hitRadius: 0,
          pierceRampPerHit: 0,
          shieldMultiplier: 1.0,
          hitEnemyIds: [],
          distanceTraveled: 0,
          maxDistance: effectiveRange + 2,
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
        const target = selectTarget(
          board.enemies,
          tower,
          effectiveRange,
          canSeeCloaked,
        );
        if (!target) break;

        tower.shotCount += 1;
        let baseDmg = def.damage;
        if (tower.pathA >= 2) {
          if (tower.focusTargetId === target.id) {
            tower.focusStacks = Math.min(8, tower.focusStacks + 1);
          } else {
            tower.focusTargetId = target.id;
            tower.focusStacks = 1;
          }
          baseDmg *= 1 + 0.12 * tower.focusStacks;
        }

        const dx = target.x - tower.gx;
        const dy = target.y - tower.gy;
        const len = Math.hypot(dx, dy);
        const ux = len > RANGE_EPSILON ? dx / len : 1;
        const uy = len > RANGE_EPSILON ? dy / len : 0;
        const speed = def.projectileSpeed ?? 16;

        const maxPierce = tower.evolved
          ? 999
          : tower.pathA >= 1
            ? 4
            : (def.pierceCount ?? 2);

        const endX = tower.gx + ux * (effectiveRange + 0.5);
        const endY = tower.gy + uy * (effectiveRange + 0.5);

        // Rift Lance Evo spawns 2 RIFT_TRAIL zones along shot line
        if (tower.evolved) {
          for (const frac of [0.35, 0.7]) {
            board.nextEntitySeq += 1;
            board.zones.push({
              id: `zone-${board.boardIndex}-${board.nextEntitySeq}`,
              kind: 'RIFT_TRAIL',
              sourceTowerId: tower.id,
              x: tower.gx + (endX - tower.gx) * frac,
              y: tower.gy + (endY - tower.gy) * frac,
              radius: 0.9,
              remainingSec: 1.5,
              dps: 30,
              slowFactor: 0,
            });
          }
        }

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
          damage: baseDmg,
          forceVexCrit,
          targetEnemyId: null,
          targetX: endX,
          targetY: endY,
          splashRadius: 0,
          spawnsSlagZone: false,
          maxPierce,
          hitRadius: def.pierceHitRadius ?? 0.42,
          pierceRampPerHit: tower.pathA >= 1 ? 0.15 : 0,
          shieldMultiplier: tower.pathB >= 1 ? 2.0 : 1.0,
          hitEnemyIds: [],
          distanceTraveled: 0,
          maxDistance: effectiveRange + 0.5,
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

        events.push(
          ...triggerPrismShatter(board, map, tower, target, canSeeCloaked, tick),
        );
        break;
      }

      case 'INSTANT_BEAM': {
        const beamCount = tower.pathA >= 2 ? 3 : 1;
        const targets = selectTargetsInRange(
          board.enemies,
          tower,
          effectiveRange,
          true,
        ).slice(0, beamCount);
        if (targets.length === 0) break;

        const hitPts: GridPoint[] = targets.map((t) => ({ x: t.x, y: t.y }));
        for (const target of targets) {
          if (target.hp <= 0) continue;
          const wasVexedBeforeHit = target.vexedRemainingSec > 0;
          events.push(...applyTowerMark(board, target, tower.type, tower.id, tick));
          if (tower.pathA >= 2 && wasVexedBeforeHit) {
            target.vexedRemainingSec = Math.max(target.vexedRemainingSec, 4.0);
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
          points: hitPts,
          tick,
        });
        break;
      }

      case 'MELEE_CLEAVE': {
        const maxTargets =
          tower.pathA >= 2 ? 9999 : (def.maxTargets ?? 6);
        const targets = selectTargetsInRange(
          board.enemies,
          tower,
          effectiveRange,
          canSeeCloaked,
        ).slice(0, maxTargets);
        if (targets.length === 0) break;

        tower.shotCount += 1;
        const isPullCleave = tower.evolved && tower.shotCount % 4 === 0;
        const pts: GridPoint[] = targets.map((t) => ({ x: t.x, y: t.y }));
        const vexedHit: EnemyEntity[] = [];

        for (const target of targets) {
          if (target.hp <= 0) continue;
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

          if (target.hp <= 0) continue;

          // Bone Reaper A1: execute unshielded non-boss < 15% HP
          if (
            tower.pathA >= 1 &&
            !target.isBoss &&
            target.shield <= 0 &&
            target.hp / target.maxHp < 0.15
          ) {
            events.push(
              ...applyEnemyDamage(
                board,
                target,
                target.hp + 1,
                {
                  pure: true,
                  noVexCrit: true,
                  skipFracturedGreedPenalty: true,
                  sourceTowerId: tower.id,
                  tick,
                },
                map,
              ),
            );
            if (tower.pathA >= 2) {
              cooldownReductionFactor += 0.35;
            }
          }

          if (target.hp <= 0) continue;

          // Bone Reaper B1/B2: Rupture on unshielded targets
          if (tower.pathB >= 1 && target.shield <= 0) {
            target.ruptureBaseDps = 14;
            target.ruptureRemainingSec = Math.max(target.ruptureRemainingSec, 3.0);
            target.ruptureDoubleOnFast =
              target.ruptureDoubleOnFast || tower.pathB >= 2;
            target.ruptureSourceTowerId = tower.id;
          }

          // Ossuary Maw Evo: every 4th cleave pulls non-boss 0.5t backwards
          if (isPullCleave && !target.isBoss) {
            target.distanceTraveled = Math.max(0, target.distanceTraveled - 0.5);
            const pulled = samplePathAtDistance(
              map.waypoints,
              target.distanceTraveled,
            );
            target.x = pulled.x;
            target.y = pulled.y;
            target.waypointIndex = pulled.waypointIndex;
            target.progress =
              map.totalPathLength > 0
                ? target.distanceTraveled / map.totalPathLength
                : 0;
          }
        }

        const effectiveCd =
          cooldownReductionFactor > 0
            ? Math.max(
                1,
                Math.round(cooldown * Math.max(0.1, 1 - cooldownReductionFactor)),
              )
            : cooldown;

        tower.cooldownTicks = effectiveCd;
        tower.lastFiredTick = tick;

        events.push({
          type: 'TOWER_FIRED',
          boardIndex: board.boardIndex,
          towerId: tower.id,
          towerType: tower.type,
          attackKind: def.kind,
          origin: { x: tower.gx, y: tower.gy },
          points: pts,
          cleaveRadius: effectiveRange,
          tick,
        });

        events.push(...triggerCursedHarvest(board, map, tower, vexedHit, tick));
        break;
      }

      case 'CHAIN_LIGHTNING': {
        const primary = selectTarget(
          board.enemies,
          tower,
          effectiveRange,
          canSeeCloaked,
        );
        if (!primary) break;

        tower.shotCount += 1;
        const baseChainCount = tower.pathA >= 1 ? 5 : (def.chainTargets ?? 3);

        const mireLink = getActiveChemistryLinkForTower(
          board,
          tower.id,
          'VOLATILE_MIRE',
        );
        let hasDrenched = primary.drenchedRemainingSec > 0;
        let maxChain =
          mireLink && hasDrenched
            ? baseChainCount + VOLATILE_MIRE_BONUS_TARGETS
            : baseChainCount;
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
            if (!isEnemyTargetable(candidate, canSeeCloaked)) continue;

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
            maxChain = baseChainCount + VOLATILE_MIRE_BONUS_TARGETS;
            chainRange = VOLATILE_MIRE_RANGE;
          }
        }

        const primaryPos = { x: primary.x, y: primary.y };
        const pts: GridPoint[] = chain.map((e) => ({ x: e.x, y: e.y }));

        for (let i = 0; i < chain.length; i += 1) {
          const target = chain[i]!;
          if (target.hp <= 0) continue;

          const wasVexed = target.vexedRemainingSec > 0;
          events.push(...applyTowerMark(board, target, tower.type, tower.id, tick));

          if (tower.pathA >= 1 && wasVexed) {
            target.vexedRemainingSec = Math.min(
              6.0,
              target.vexedRemainingSec + 2.0,
            );
          }

          if (tower.pathB >= 2) {
            target.riftDynamoMarked = true;
          }

          const dmg =
            tower.pathA >= 2 && wasVexed
              ? def.damage * Math.pow(1.25, i)
              : def.damage * Math.pow(1 - falloff, i);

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

        // Sovereign Rift Evo: every 5th chain triggers 60 pure AoE mini-Cataclysm in 1.5t
        if (tower.evolved && tower.shotCount % 5 === 0) {
          const miniTargets = board.enemies.filter(
            (e) =>
              e.hp > 0 &&
              Math.hypot(e.x - primaryPos.x, e.y - primaryPos.y) <=
                1.5 + RANGE_EPSILON,
          );
          for (const mt of miniTargets) {
            if (mt.hp <= 0) continue;
            events.push(
              ...applyEnemyDamage(
                board,
                mt,
                60,
                { pure: true, sourceTowerId: tower.id, tick },
                map,
              ),
            );
          }
          events.push({
            type: 'GROUND_PULSE',
            boardIndex: board.boardIndex,
            kind: 'MINI_CATACLYSM',
            x: primaryPos.x,
            y: primaryPos.y,
            radius: 1.5,
            colorHex: '#9D4EDD',
            tick,
          });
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
          board.stats.chemistryProcs += 1;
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

let cooldownReductionFactor = 0;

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

    const sourceTower = board.towers.find((t) => t.id === proj.sourceTowerId);
    const canSeeCloaked =
      proj.towerType === 'LANTERN_WARD' ||
      (sourceTower
        ? getTowerAuraStatus(board, sourceTower).sharesTrueSight
        : false);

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
            (isEnemyTargetable(e, canSeeCloaked) || e.id === proj.targetEnemyId) &&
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
          const wasVexed = enemy.vexedRemainingSec > 0;

          if (
            proj.towerType === 'CINDER_SPIRE' &&
            sourceTower &&
            sourceTower.pathA >= 1
          ) {
            enemy.armorShredAmount = Math.max(enemy.armorShredAmount, 0.3);
            enemy.armorShredRemainingSec = Math.max(
              enemy.armorShredRemainingSec,
              4.0,
            );
          }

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

          // Cinder Evo (Ashen Monolith): direct hit on Vexed triggers +45% 1.2t shockwave
          if (
            proj.towerType === 'CINDER_SPIRE' &&
            sourceTower?.evolved &&
            wasVexed
          ) {
            const shockDmg = proj.damage * 0.45;
            const shockTargets = board.enemies.filter(
              (other) =>
                other.hp > 0 &&
                other.id !== enemy.id &&
                Math.hypot(other.x - enemy.x, other.y - enemy.y) <=
                  1.2 + RANGE_EPSILON,
            );
            for (const st of shockTargets) {
              if (st.hp <= 0) continue;
              events.push(
                ...applyEnemyDamage(
                  board,
                  st,
                  shockDmg,
                  {
                    sourceTowerId: proj.sourceTowerId,
                    forceVexCrit: proj.forceVexCrit,
                    tick,
                  },
                  map,
                ),
              );
            }
            events.push({
              type: 'GROUND_PULSE',
              boardIndex: board.boardIndex,
              kind: 'ASHEN_NOVA',
              x: enemy.x,
              y: enemy.y,
              radius: 1.2,
              colorHex: '#FF9500',
              tick,
            });
          }

          if (enemy.hp > 0) {
            if (def.scorchDps && def.scorchDurationSec) {
              enemy.scorchDps = def.scorchDps;
              enemy.scorchRemainingSec = def.scorchDurationSec;
              enemy.scorchSourceTowerId = proj.sourceTowerId;
              if (sourceTower && sourceTower.pathB >= 2) {
                enemy.scorchCanVexCrit = true;
              }
            }
            if (def.slowFactor && def.slowDurationSec) {
              applyDrenchedFromTarTower(enemy, sourceTower);
            }
          }
        }

        // Cinder A2 Slag Mortar zone
        if (proj.spawnsSlagZone && sourceTower) {
          board.nextEntitySeq += 1;
          board.zones.push({
            id: `zone-${board.boardIndex}-${board.nextEntitySeq}`,
            kind: 'SLAG_FIRE',
            sourceTowerId: sourceTower.id,
            x: proj.x,
            y: proj.y,
            radius: 1.3,
            remainingSec: 3.0,
            dps: 25,
            slowFactor: 0,
          });
        }

        // Tar A2 Sump Pool zone
        if (
          proj.towerType === 'TAR_CENSER' &&
          sourceTower &&
          sourceTower.pathA >= 2
        ) {
          spawnTarPoolZone(board, sourceTower, proj.x, proj.y);
        }

        // IGNITE_OIL Chemistry Proc
        if (igniteLink && drenchedHit) {
          const cx = drenchedHit.x;
          const cy = drenchedHit.y;
          const conduitMult = igniteLink.link.hasConduit ? CONDUIT_DAMAGE_MULT : 1.0;
          const calderaMult = hasEvolvedTarPartner(board, igniteLink.link)
            ? 1.25
            : 1.0;
          const oilDmg = IGNITE_OIL_DAMAGE * conduitMult * calderaMult;

          const oilTargets = board.enemies.filter(
            (e) =>
              e.hp > 0 &&
              isEnemyTargetable(e, canSeeCloaked) &&
              Math.hypot(e.x - cx, e.y - cy) <= IGNITE_OIL_RADIUS + RANGE_EPSILON,
          );

          for (const target of oilTargets) {
            if (target.hp <= 0) continue;
            target.drenchedRemainingSec = 0;
            target.drenchedSlowFactor = 0;
            target.drenchedDamageAmp = 0;
            target.drenchedBonusCash = 0;
            target.drenchedVexSpreadBonus = 0;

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
          board.stats.chemistryProcs += 1;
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
      if (!isEnemyTargetable(enemy, canSeeCloaked)) continue;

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
      const hitIndex = proj.hitEnemyIds.length;
      proj.hitEnemyIds.push(hit.enemy.id);

      const hitDmg = proj.damage * (1 + proj.pierceRampPerHit * hitIndex);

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
          hitDmg,
          {
            sourceTowerId: proj.sourceTowerId,
            forceVexCrit: proj.forceVexCrit,
            shieldMultiplier: proj.shieldMultiplier,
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

  const events: SimEvent[] = [];
  events.push(...updateTrueSightPass(board, tick));
  events.push(...stepGroundZonesPass(board, map, dt, tick));
  events.push(...stepStatusEffectsPass(board, map, dt, tick));

  // Reset per-cleave cooldownReductionFactor safely inside fireTowerPass scope
  cooldownReductionFactor = 0;
  events.push(...fireTowerPass(board, map, tick));
  events.push(...stepProjectilesPass(board, map, dt, tick));
  return events;
}
