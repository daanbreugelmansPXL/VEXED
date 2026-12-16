import type { SimEvent } from '../core/events';
import type { BoardState, GridPoint, MapDefinition } from '../state/types';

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

const WRAP_EPSILON = 1e-9;

/**
 * Advances all path-following entities on a board by one fixed simulation step.
 */
export function stepBoardPathing(
  board: BoardState,
  map: MapDefinition,
  dt: number,
  tick: number,
): SimEvent[] {
  const events: SimEvent[] = [];
  const totalLen = map.totalPathLength;

  if (totalLen <= 0) return events;

  for (const entity of board.entities) {
    if (entity.kind !== 'TEST_WALKER') continue;

    entity.prevX = entity.x;
    entity.prevY = entity.y;
    entity.wrappedThisTick = false;

    entity.distanceTraveled += entity.speedTilesPerSec * dt;

    if (entity.distanceTraveled + WRAP_EPSILON >= totalLen) {
      while (entity.distanceTraveled + WRAP_EPSILON >= totalLen) {
        entity.distanceTraveled = Math.max(0, entity.distanceTraveled - totalLen);
        entity.loopCount += 1;
      }
      entity.wrappedThisTick = true;
      events.push({
        type: 'WALKER_LOOPED',
        boardIndex: board.boardIndex,
        entityId: entity.id,
        loopCount: entity.loopCount,
        tick,
      });
    }

    const sample = samplePathAtDistance(map.waypoints, entity.distanceTraveled);
    entity.x = sample.x;
    entity.y = sample.y;
    entity.waypointIndex = sample.waypointIndex;
    entity.progress = entity.distanceTraveled / totalLen;

    // Prevent render interpolation from streaking diagonally from exit back to spawn.
    if (entity.wrappedThisTick) {
      entity.prevX = entity.x;
      entity.prevY = entity.y;
    }
  }

  return events;
}
