import type { SimEvent } from '../core/events';
import { TOWER_DEFINITIONS } from '../data/towers';
import {
  EVO_COST,
  TOWER_UPGRADE_TREES,
  type UpgradePath,
  type UpgradeTierDef,
} from '../data/upgrades';
import type { BoardState, TowerEntity } from '../state/types';
import { isTowerOperational } from './chemistry';
import { OVER_VEX_FIRE_RATE_MULT } from './powers';

export const LANTERN_AURA_BASE_RADIUS = 1.5;
export const LANTERN_AURA_EVO_RADIUS = 2.0;
export const LANTERN_CHOIR_SPEED_BONUS = 1.15;
export const LANTERN_TITHE_VEX_BONUS = 1.5;
export const SOVEREIGN_RIFT_SPEED_BONUS = 1.25;

export function getPathTier(tower: TowerEntity, path: UpgradePath): number {
  return path === 'A' ? tower.pathA : tower.pathB;
}

export function isPathLockedByCrosspath(
  tower: TowerEntity,
  path: UpgradePath,
): boolean {
  const current = getPathTier(tower, path);
  const other = path === 'A' ? tower.pathB : tower.pathA;
  return current === 1 && other >= 2;
}

export function getNextUpgradeTierDef(
  tower: TowerEntity,
  path: UpgradePath,
): UpgradeTierDef | null {
  const tier = getPathTier(tower, path);
  if (tier >= 2) return null;
  const tree = TOWER_UPGRADE_TREES[tower.type];
  const list = path === 'A' ? tree.pathA : tree.pathB;
  return list[tier] ?? null;
}

export function canUpgradeTower(
  board: BoardState,
  towerId: string,
  path: UpgradePath,
): boolean {
  if (board.status !== 'PREP' && board.status !== 'PLAYING') {
    return false;
  }
  const tower = board.towers.find((t) => t.id === towerId);
  if (!tower) return false;

  const tier = getPathTier(tower, path);
  if (tier >= 2) return false;
  if (isPathLockedByCrosspath(tower, path)) return false;

  const nextDef = getNextUpgradeTierDef(tower, path);
  if (!nextDef) return false;

  return board.cash >= nextDef.cost;
}

export function upgradeTower(
  board: BoardState,
  towerId: string,
  path: UpgradePath,
  tick: number,
): SimEvent[] {
  if (!canUpgradeTower(board, towerId, path)) {
    return [];
  }

  const tower = board.towers.find((t) => t.id === towerId);
  if (!tower) return [];

  const nextDef = getNextUpgradeTierDef(tower, path);
  if (!nextDef) return [];

  board.cash -= nextDef.cost;
  tower.totalInvested += nextDef.cost;

  if (path === 'A') {
    tower.pathA += 1;
  } else {
    tower.pathB += 1;
  }

  return [
    {
      type: 'TOWER_UPGRADED',
      boardIndex: board.boardIndex,
      towerId: tower.id,
      path,
      newTier: getPathTier(tower, path),
      cost: nextDef.cost,
      tick,
    },
  ];
}

export function canEvolveTower(board: BoardState, towerId: string): boolean {
  if (board.status !== 'PREP' && board.status !== 'PLAYING') {
    return false;
  }
  const tower = board.towers.find((t) => t.id === towerId);
  if (!tower || tower.evolved) return false;

  const tree = TOWER_UPGRADE_TREES[tower.type];
  return tower.evoProgress >= tree.evoTarget && board.cash >= EVO_COST;
}

export function evolveTower(
  board: BoardState,
  towerId: string,
  tick: number,
): SimEvent[] {
  if (!canEvolveTower(board, towerId)) {
    return [];
  }

  const tower = board.towers.find((t) => t.id === towerId);
  if (!tower) return [];

  board.cash -= EVO_COST;
  tower.totalInvested += EVO_COST;
  tower.evolved = true;
  board.stats.evolutionsUnlocked += 1;

  return [
    {
      type: 'TOWER_EVOLVED',
      boardIndex: board.boardIndex,
      towerId: tower.id,
      towerType: tower.type,
      gx: tower.gx,
      gy: tower.gy,
      cost: EVO_COST,
      tick,
    },
  ];
}

export function getEffectiveTowerRange(tower: TowerEntity): number {
  if (tower.type === 'BONE_REAPER' && tower.evolved) {
    return 2.1;
  }
  return TOWER_DEFINITIONS[tower.type].range;
}

export function getLanternAuraRadius(lantern: TowerEntity): number {
  return lantern.evolved ? LANTERN_AURA_EVO_RADIUS : LANTERN_AURA_BASE_RADIUS;
}

export function getSovereignAllyId(
  board: BoardState,
  hexTower: TowerEntity,
): string | null {
  if (hexTower.type !== 'HEX_CONDUIT' || !hexTower.evolved) return null;
  if (!isTowerOperational(hexTower)) return null;

  let best: TowerEntity | null = null;
  let bestDist = Infinity;

  for (const candidate of board.towers) {
    if (candidate.id === hexTower.id || !isTowerOperational(candidate)) continue;
    const d = Math.hypot(candidate.gx - hexTower.gx, candidate.gy - hexTower.gy);
    if (d < bestDist - 1e-9) {
      bestDist = d;
      best = candidate;
    }
  }

  return best?.id ?? null;
}

export interface TowerAuraStatus {
  hasChoirSpeed: boolean;
  sharesTrueSight: boolean;
  hasRadiantVexBonus: boolean;
  hasSovereignSpeed: boolean;
}

export function getTowerAuraStatus(
  board: BoardState,
  tower: TowerEntity,
): TowerAuraStatus {
  let hasChoirSpeed = false;
  let sharesTrueSight = false;
  let hasRadiantVexBonus = false;
  let hasSovereignSpeed = false;

  for (const other of board.towers) {
    if (!isTowerOperational(other)) continue;

    if (other.type === 'LANTERN_WARD' && other.id !== tower.id) {
      const dist = Math.hypot(other.gx - tower.gx, other.gy - tower.gy);
      const radius = getLanternAuraRadius(other);
      if (dist <= radius + 1e-9) {
        if (other.pathB >= 1) {
          hasChoirSpeed = true;
        }
        if (other.pathB >= 2) {
          sharesTrueSight = true;
          hasRadiantVexBonus = true;
        }
      }
    }

    if (other.type === 'HEX_CONDUIT' && other.evolved) {
      if (other.id === tower.id && getSovereignAllyId(board, other) !== null) {
        hasSovereignSpeed = true;
      } else if (getSovereignAllyId(board, other) === tower.id) {
        hasSovereignSpeed = true;
      }
    }
  }

  return {
    hasChoirSpeed,
    sharesTrueSight,
    hasRadiantVexBonus,
    hasSovereignSpeed,
  };
}

export function getEffectiveFireRate(
  board: BoardState,
  tower: TowerEntity,
): number {
  const def = TOWER_DEFINITIONS[tower.type];
  let rate = def.fireRate;

  if (tower.type === 'CINDER_SPIRE' && tower.pathB >= 2) {
    rate *= 1.4;
  }

  if (tower.overVexTicks > 0) {
    rate *= OVER_VEX_FIRE_RATE_MULT;
  }

  const aura = getTowerAuraStatus(board, tower);
  if (aura.hasChoirSpeed) {
    rate *= LANTERN_CHOIR_SPEED_BONUS;
  }
  if (aura.hasSovereignSpeed) {
    rate *= SOVEREIGN_RIFT_SPEED_BONUS;
  }

  return rate;
}
