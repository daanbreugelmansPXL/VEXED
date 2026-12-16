import type { SimEvent } from '../core/events';
import { TOWER_DEFINITIONS, type TowerTypeId } from '../data/towers';
import { getTileType, isInBounds } from '../data/maps';
import type {
  BoardState,
  MapDefinition,
  TargetingMode,
  TowerEntity,
} from '../state/types';
import { recomputeChemistryLinks } from './chemistry';

export const SELL_REFUND_RATE = 0.75;

export function hasTowerAt(board: BoardState, gx: number, gy: number): boolean {
  return board.towers.some((t) => t.gx === gx && t.gy === gy);
}

export function canPlaceTower(
  board: BoardState,
  map: MapDefinition,
  towerType: TowerTypeId,
  gx: number,
  gy: number,
): boolean {
  if (board.status !== 'PREP' && board.status !== 'PLAYING') {
    return false;
  }
  if (board.allowedTowers !== null && !board.allowedTowers.includes(towerType)) {
    return false;
  }
  if (!isInBounds(map, gx, gy)) {
    return false;
  }
  const tile = getTileType(map, gx, gy);
  if (tile !== 'BUILD' && tile !== 'CONDUIT') {
    return false;
  }
  if (hasTowerAt(board, gx, gy)) {
    return false;
  }
  const def = TOWER_DEFINITIONS[towerType];
  return board.cash >= def.cost;
}

export function placeTower(
  board: BoardState,
  map: MapDefinition,
  towerType: TowerTypeId,
  gx: number,
  gy: number,
  tick: number,
): SimEvent[] {
  if (!canPlaceTower(board, map, towerType, gx, gy)) {
    return [];
  }

  const def = TOWER_DEFINITIONS[towerType];
  const tile = getTileType(map, gx, gy);
  const onConduit = tile === 'CONDUIT';

  board.cash -= def.cost;
  board.nextEntitySeq += 1;

  const tower: TowerEntity = {
    id: `tower-${board.boardIndex}-${board.nextEntitySeq}`,
    type: towerType,
    gx,
    gy,
    onConduit,
    targeting: 'FIRST',
    cooldownTicks: 0,
    disabledTicks: 0,
    overVexTicks: 0,
    overheatTicks: 0,
    lastFiredTick: -999,
    totalInvested: def.cost,
    kills: 0,
    totalDamageDealt: 0,
    vexTriggers: 0,
    pathA: 0,
    pathB: 0,
    evolved: false,
    evoProgress: 0,
    shotCount: 0,
    focusTargetId: null,
    focusStacks: 0,
    siphonKillCounter: 0,
    evoPulseCooldownTicks: 0,
  };

  board.towers.push(tower);
  recomputeChemistryLinks(board);

  return [
    {
      type: 'TOWER_PLACED',
      boardIndex: board.boardIndex,
      towerId: tower.id,
      towerType,
      gx,
      gy,
      onConduit,
      cost: def.cost,
      tick,
    },
  ];
}

export function getSellRefund(tower: TowerEntity): number {
  return Math.round(tower.totalInvested * SELL_REFUND_RATE);
}

export function sellTower(
  board: BoardState,
  towerId: string,
  tick: number,
): SimEvent[] {
  const idx = board.towers.findIndex((t) => t.id === towerId);
  if (idx === -1) return [];

  const tower = board.towers[idx]!;
  const refund = getSellRefund(tower);
  board.cash += refund;
  board.towers.splice(idx, 1);
  recomputeChemistryLinks(board);

  return [
    {
      type: 'TOWER_SOLD',
      boardIndex: board.boardIndex,
      towerId,
      refund,
      tick,
    },
  ];
}

export function setTowerTargeting(
  board: BoardState,
  towerId: string,
  targeting: TargetingMode,
  tick: number,
): SimEvent[] {
  const tower = board.towers.find((t) => t.id === towerId);
  if (!tower || tower.targeting === targeting) return [];

  tower.targeting = targeting;
  return [
    {
      type: 'TOWER_TARGETING_CHANGED',
      boardIndex: board.boardIndex,
      towerId,
      targeting,
      tick,
    },
  ];
}
