import type { SimEvent } from '../core/events';
import type { TowerTypeId } from '../data/towers';
import type { BoardState, EnemyEntity } from '../state/types';

export const MARK_DURATION_SEC = 3.0;
export const VEXED_DURATION_SEC = 4.0;
export const VEX_CRIT_MULTIPLIER = 1.3;
export const CASCADE_RADIUS = 1.4;
export const CASCADE_MAX_TARGETS = 3;
export const CASCADE_MAX_DEPTH = 2;
export const CASCADE_DAMAGE_RATIO = 0.15;
export const CASCADE_SPREAD_DURATION_SEC = 2.5;
export const VEX_KILL_CHARGE = 2.0;
export const VEX_KILL_CONDUIT_CHARGE = 2.2;

/**
 * Applies a tower-type mark (3.0s). When an enemy has >= 2 unique active marks,
 * it becomes VEXED (4.0s) and triggers VEX_TRIGGERED on initial application.
 */
export function applyTowerMark(
  board: BoardState,
  enemy: EnemyEntity,
  towerType: TowerTypeId,
  sourceTowerId: string,
  tick: number,
): SimEvent[] {
  if (enemy.hp <= 0) return [];

  enemy.marks[towerType] = MARK_DURATION_SEC;

  let activeMarkCount = 0;
  for (const val of Object.values(enemy.marks)) {
    if (val !== undefined && val > 0) {
      activeMarkCount += 1;
    }
  }

  if (activeMarkCount < 2) {
    return [];
  }

  if (enemy.vexedRemainingSec <= 0) {
    enemy.vexedRemainingSec = VEXED_DURATION_SEC;
    enemy.vexCascadeDepth = 0;

    const sourceTower = board.towers.find((t) => t.id === sourceTowerId);
    if (sourceTower) {
      sourceTower.vexTriggers += 1;
      if (sourceTower.type === 'HEX_CONDUIT') {
        sourceTower.evoProgress = sourceTower.vexTriggers;
      }
    }

    return [
      {
        type: 'VEX_TRIGGERED',
        boardIndex: board.boardIndex,
        enemyId: enemy.id,
        sourceTowerId,
        tick,
      },
    ];
  }

  enemy.vexedRemainingSec = Math.max(enemy.vexedRemainingSec, VEXED_DURATION_SEC);
  return [];
}
