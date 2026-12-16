import { DEFAULT_MAP, getMapById } from '../data/maps';
import type { BoardState, MatchState, SimSpeed } from '../state/types';
import { stepBoardPathing } from '../systems/pathing';
import type { Command } from './commands';
import type { SimEvent } from './events';
import { SeededRNG } from './rng';

export const TICK_RATE = 60;
export const DT = 1 / TICK_RATE;
export const MAX_FRAME_DELTA = 0.25;

function createInitialBoard(boardIndex: number): BoardState {
  const map = DEFAULT_MAP;
  return {
    boardIndex,
    mapId: map.id,
    cash: 260,
    eco: 40,
    vex: 25,
    hp: 20,
    entities: [
      {
        id: `test-walker-${boardIndex}`,
        kind: 'TEST_WALKER',
        x: map.spawn.x,
        y: map.spawn.y,
        prevX: map.spawn.x,
        prevY: map.spawn.y,
        speedTilesPerSec: 1.5,
        waypointIndex: 0,
        distanceTraveled: 0,
        progress: 0,
        loopCount: 0,
        wrappedThisTick: false,
      },
    ],
  };
}

export function createInitialMatchState(seed = 1337, boardCount = 1): MatchState {
  const boards = Array.from({ length: Math.max(1, boardCount) }, (_, idx) =>
    createInitialBoard(idx),
  );

  return {
    seed: seed >>> 0,
    tick: 0,
    paused: false,
    speed: 1,
    boards,
  };
}

/**
 * Fixed-timestep deterministic simulation runner (60Hz).
 */
export class SimulationLoop {
  private readonly state: MatchState;
  private readonly rng: SeededRNG;
  private accumulator = 0;
  private commandQueue: Command[] = [];

  constructor(seed = 1337, boardCount = 1) {
    this.state = createInitialMatchState(seed, boardCount);
    this.rng = new SeededRNG(seed);
  }

  getState(): Readonly<MatchState> {
    return this.state;
  }

  getRng(): SeededRNG {
    return this.rng;
  }

  enqueueCommand(command: Command): void {
    this.commandQueue.push(command);
  }

  setPaused(paused: boolean): SimEvent[] {
    if (this.state.paused === paused) return [];
    this.state.paused = paused;
    return [{ type: 'PAUSE_CHANGED', paused, tick: this.state.tick }];
  }

  togglePaused(): SimEvent[] {
    return this.setPaused(!this.state.paused);
  }

  setSpeed(speed: SimSpeed): SimEvent[] {
    if (this.state.speed === speed) return [];
    this.state.speed = speed;
    return [{ type: 'SPEED_CHANGED', speed, tick: this.state.tick }];
  }

  toggleSpeed(): SimEvent[] {
    return this.setSpeed(this.state.speed === 1 ? 2 : 1);
  }

  flushCommands(): SimEvent[] {
    if (this.commandQueue.length === 0) return [];
    const pending = this.commandQueue;
    this.commandQueue = [];
    const events: SimEvent[] = [];

    for (const cmd of pending) {
      switch (cmd.type) {
        case 'SET_PAUSE':
          events.push(...this.setPaused(cmd.paused));
          break;
        case 'TOGGLE_PAUSE':
          events.push(...this.togglePaused());
          break;
        case 'SET_SPEED':
          events.push(...this.setSpeed(cmd.speed));
          break;
        case 'TOGGLE_SPEED':
          events.push(...this.toggleSpeed());
          break;
      }
    }

    return events;
  }

  stepTick(): SimEvent[] {
    this.state.tick += 1;
    const events: SimEvent[] = [];

    for (const board of this.state.boards) {
      const map = getMapById(board.mapId);
      events.push(...stepBoardPathing(board, map, DT, this.state.tick));
    }

    events.push({ type: 'TICK_ADVANCED', tick: this.state.tick });
    return events;
  }

  advance(deltaSeconds: number): SimEvent[] {
    const events = this.flushCommands();
    if (this.state.paused) {
      return events;
    }

    const clampedDelta = Math.min(Math.max(deltaSeconds, 0), MAX_FRAME_DELTA);
    this.accumulator += clampedDelta * this.state.speed;

    while (this.accumulator >= DT) {
      this.accumulator -= DT;
      events.push(...this.stepTick());
    }

    return events;
  }

  getInterpolationAlpha(): number {
    if (this.state.paused) return 1;
    return Math.min(1, Math.max(0, this.accumulator / DT));
  }
}
