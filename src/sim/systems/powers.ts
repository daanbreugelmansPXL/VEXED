import type { SimEvent } from '../core/events';
import { VEX_POWER_DEFINITIONS, type VexPowerId } from '../data/powers';
import type { BoardState, GridPoint, MapDefinition, TowerEntity } from '../state/types';
import { applyEnemyDamage } from './damage';

export const OVER_VEX_DURATION_TICKS = 5 * 60; // 300 ticks
export const OVERHEAT_DURATION_TICKS = Math.round(2.5 * 60); // 150 ticks
export const OVER_VEX_FIRE_RATE_MULT = 2.2;

export const RIFT_SHACKLE_RADIUS = 2.2;
export const RIFT_SHACKLE_VEX_SEC = 4.0;
export const RIFT_SHACKLE_SLOW_SEC = 3.5;
export const RIFT_SHACKLE_SLOW_FACTOR = 0.45;

export const CATACLYSM_BASE_DMG = 120;
export const CATACLYSM_MAX_HP_RATIO = 0.18;
export const CATACLYSM_STUN_SEC = 1.0;

export function isTowerEligibleForOverVex(tower: TowerEntity): boolean {
  return (
    tower.overVexTicks === 0 &&
    tower.overheatTicks === 0 &&
    tower.disabledTicks === 0
  );
}

export function canActivatePower(
  board: BoardState,
  power: VexPowerId,
  towerId?: string,
): boolean {
  if (board.status !== 'PLAYING') return false;

  const def = VEX_POWER_DEFINITIONS[power];
  if (board.vex < def.cost) return false;
  if (board.powerCooldowns[power] > 0) return false;

  if (power === 'OVER_VEX') {
    if (towerId) {
      const tower = board.towers.find((t) => t.id === towerId);
      return tower ? isTowerEligibleForOverVex(tower) : false;
    }
    return board.towers.some((t) => isTowerEligibleForOverVex(t));
  }

  if (power === 'CATACLYSM') {
    return board.enemies.some((e) => e.hp > 0 && e.vexedRemainingSec > 0);
  }

  return true;
}

export function activateOverVex(
  board: BoardState,
  towerId: string,
  tick: number,
): SimEvent[] {
  if (!canActivatePower(board, 'OVER_VEX', towerId)) {
    return [];
  }

  const tower = board.towers.find((t) => t.id === towerId);
  if (!tower) return [];

  const def = VEX_POWER_DEFINITIONS.OVER_VEX;
  board.vex -= def.cost;
  board.powerCooldowns.OVER_VEX = def.cooldownTicks;
  tower.overVexTicks = OVER_VEX_DURATION_TICKS;
  board.stats.powersUsed += 1;

  return [
    {
      type: 'POWER_ACTIVATED',
      boardIndex: board.boardIndex,
      power: 'OVER_VEX',
      towerId: tower.id,
      x: tower.gx,
      y: tower.gy,
      tick,
    },
  ];
}

export function activateRiftShackle(
  board: BoardState,
  x: number,
  y: number,
  tick: number,
): SimEvent[] {
  if (!canActivatePower(board, 'RIFT_SHACKLE')) {
    return [];
  }

  const def = VEX_POWER_DEFINITIONS.RIFT_SHACKLE;
  board.vex -= def.cost;
  board.powerCooldowns.RIFT_SHACKLE = def.cooldownTicks;
  board.stats.powersUsed += 1;

  const events: SimEvent[] = [];

  for (const enemy of board.enemies) {
    if (enemy.hp <= 0) continue;
    if (Math.hypot(enemy.x - x, enemy.y - y) > RIFT_SHACKLE_RADIUS + 1e-9) continue;

    enemy.vexedRemainingSec = Math.max(enemy.vexedRemainingSec, RIFT_SHACKLE_VEX_SEC);
    enemy.shackleRemainingSec = Math.max(
      enemy.shackleRemainingSec,
      RIFT_SHACKLE_SLOW_SEC,
    );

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

  events.push({
    type: 'POWER_ACTIVATED',
    boardIndex: board.boardIndex,
    power: 'RIFT_SHACKLE',
    x,
    y,
    radius: RIFT_SHACKLE_RADIUS,
    tick,
  });

  return events;
}

export function activateCataclysm(
  board: BoardState,
  map: MapDefinition,
  tick: number,
): SimEvent[] {
  if (!canActivatePower(board, 'CATACLYSM')) {
    return [];
  }

  const def = VEX_POWER_DEFINITIONS.CATACLYSM;
  board.vex -= def.cost;
  board.powerCooldowns.CATACLYSM = def.cooldownTicks;
  board.stats.powersUsed += 1;

  const targets = board.enemies.filter((e) => e.hp > 0 && e.vexedRemainingSec > 0);
  const hitPoints: GridPoint[] = targets.map((e) => ({ x: e.x, y: e.y }));
  const events: SimEvent[] = [];

  for (const enemy of targets) {
    if (enemy.hp <= 0) continue;
    const dmg = CATACLYSM_BASE_DMG + CATACLYSM_MAX_HP_RATIO * enemy.maxHp;
    enemy.stunRemainingSec = Math.max(enemy.stunRemainingSec, CATACLYSM_STUN_SEC);
    events.push(
      ...applyEnemyDamage(
        board,
        enemy,
        dmg,
        { pure: true, noVexCrit: true, tick },
        map,
      ),
    );
  }

  events.push({
    type: 'POWER_ACTIVATED',
    boardIndex: board.boardIndex,
    power: 'CATACLYSM',
    points: hitPoints,
    tick,
  });

  return events;
}

export function stepBoardPowers(board: BoardState): void {
  if (board.status !== 'PLAYING') return;

  if (board.powerCooldowns.OVER_VEX > 0) {
    board.powerCooldowns.OVER_VEX -= 1;
  }
  if (board.powerCooldowns.RIFT_SHACKLE > 0) {
    board.powerCooldowns.RIFT_SHACKLE -= 1;
  }
  if (board.powerCooldowns.CATACLYSM > 0) {
    board.powerCooldowns.CATACLYSM -= 1;
  }
}
