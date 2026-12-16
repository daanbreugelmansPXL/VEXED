import { MAX_WAVES } from '../data/waves';
import { DEFAULT_MAP, getMapById } from '../data/maps';
import type { BoardState, MatchOptions, MatchState, SimSpeed } from '../state/types';
import { stepBoardCombat } from '../systems/combat';
import {
  acceptContract,
  dismissContracts,
  stepBoardContracts,
} from '../systems/contracts';
import { debugSmiteEnemy } from '../systems/damage';
import {
  ECO_INTERVAL_TICKS,
  callWaveEarly,
  stepBoardEconomy,
  triggerTithe,
} from '../systems/economy';
import { stepBoardPathing } from '../systems/pathing';
import {
  activateCataclysm,
  activateOverVex,
  activateRiftShackle,
  stepBoardPowers,
} from '../systems/powers';
import { placeTower, sellTower, setTowerTargeting } from '../systems/towers';
import { evolveTower, upgradeTower } from '../systems/upgrades';
import {
  PREP_DURATION_TICKS,
  checkVictoryCondition,
  stepBoardWaves,
} from '../systems/waves';
import type { Command } from './commands';
import type { SimEvent } from './events';
import { SeededRNG } from './rng';

export const TICK_RATE = 60;
export const DT = 1 / TICK_RATE;
export const MAX_FRAME_DELTA = 0.25;

function createInitialBoard(boardIndex: number, options?: MatchOptions): BoardState {
  const map = DEFAULT_MAP;
  return {
    boardIndex,
    mapId: map.id,
    status: 'PREP',
    currentWave: 0,
    maxWaves: MAX_WAVES,
    waveTimerTicks: PREP_DURATION_TICKS,
    ecoTimerTicks: ECO_INTERVAL_TICKS,
    titheCooldownTicks: 0,
    cash: 260,
    eco: 40,
    vex: 25,
    maxVex: 100,
    hp: 20,
    maxHp: 20,
    nextEntitySeq: 0,
    enemies: [],
    towers: [],
    projectiles: [],
    zones: [],
    chemistryLinks: [],
    powerCooldowns: {
      OVER_VEX: 0,
      RIFT_SHACKLE: 0,
      CATACLYSM: 0,
    },
    offeredContracts: [],
    activeContract: null,
    spawnQueue: [],
    allowedTowers: options?.allowedTowers ? [...options.allowedTowers] : null,
    enableContracts: options?.enableContracts ?? true,
    stats: {
      totalKills: 0,
      vexedKills: 0,
      maxEcoReached: 40,
      chemistryProcs: 0,
      contractsCompleted: 0,
      contractsFullCleared: 0,
      evolutionsUnlocked: 0,
      powersUsed: 0,
      totalDamageDealt: 0,
      runDurationTicks: 0,
    },
  };
}

export function createInitialMatchState(
  seed = 1337,
  boardCount = 1,
  options?: MatchOptions,
): MatchState {
  const boards = Array.from({ length: Math.max(1, boardCount) }, (_, idx) =>
    createInitialBoard(idx, options),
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
  private state: MatchState;
  private rng: SeededRNG;
  private accumulator = 0;
  private commandQueue: Command[] = [];
  private readonly initialBoardCount: number;
  private matchOptions: MatchOptions;

  constructor(seed = 1337, boardCount = 1, options: MatchOptions = {}) {
    this.initialBoardCount = Math.max(1, boardCount);
    this.matchOptions = {
      allowedTowers: options.allowedTowers ? [...options.allowedTowers] : undefined,
      enableContracts: options.enableContracts,
    };
    this.state = createInitialMatchState(seed, this.initialBoardCount, this.matchOptions);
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

  restart(seed?: number, options?: MatchOptions): SimEvent[] {
    const nextSeed = (seed ?? this.state.seed) >>> 0;
    if (options !== undefined) {
      this.matchOptions = {
        allowedTowers: options.allowedTowers ? [...options.allowedTowers] : undefined,
        enableContracts: options.enableContracts,
      };
    }
    this.state = createInitialMatchState(
      nextSeed,
      this.initialBoardCount,
      this.matchOptions,
    );
    this.rng = new SeededRNG(nextSeed);
    this.accumulator = 0;
    return [{ type: 'MATCH_RESTARTED', seed: nextSeed, tick: 0 }];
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
        case 'TRIGGER_TITHE': {
          const board = this.state.boards[cmd.boardIndex ?? 0];
          if (board) {
            events.push(...triggerTithe(board, this.state.tick));
          }
          break;
        }
        case 'CALL_WAVE_EARLY': {
          const board = this.state.boards[cmd.boardIndex ?? 0];
          if (board) {
            events.push(...callWaveEarly(board, this.state.tick, this.rng));
          }
          break;
        }
        case 'PLACE_TOWER': {
          const board = this.state.boards[cmd.boardIndex ?? 0];
          if (board) {
            const map = getMapById(board.mapId);
            events.push(
              ...placeTower(
                board,
                map,
                cmd.towerType,
                cmd.gx,
                cmd.gy,
                this.state.tick,
              ),
            );
          }
          break;
        }
        case 'SELL_TOWER': {
          const board = this.state.boards[cmd.boardIndex ?? 0];
          if (board) {
            events.push(...sellTower(board, cmd.towerId, this.state.tick));
          }
          break;
        }
        case 'SET_TARGETING': {
          const board = this.state.boards[cmd.boardIndex ?? 0];
          if (board) {
            events.push(
              ...setTowerTargeting(
                board,
                cmd.towerId,
                cmd.targeting,
                this.state.tick,
              ),
            );
          }
          break;
        }
        case 'UPGRADE_TOWER': {
          const board = this.state.boards[cmd.boardIndex ?? 0];
          if (board) {
            events.push(
              ...upgradeTower(board, cmd.towerId, cmd.path, this.state.tick),
            );
          }
          break;
        }
        case 'EVOLVE_TOWER': {
          const board = this.state.boards[cmd.boardIndex ?? 0];
          if (board) {
            events.push(...evolveTower(board, cmd.towerId, this.state.tick));
          }
          break;
        }
        case 'ACCEPT_CONTRACT': {
          const board = this.state.boards[cmd.boardIndex ?? 0];
          if (board) {
            events.push(
              ...acceptContract(board, cmd.contractId, this.state.tick),
            );
          }
          break;
        }
        case 'DISMISS_CONTRACTS': {
          const board = this.state.boards[cmd.boardIndex ?? 0];
          if (board) {
            dismissContracts(board);
          }
          break;
        }
        case 'ACTIVATE_POWER': {
          const board = this.state.boards[cmd.boardIndex ?? 0];
          if (board) {
            if (cmd.power === 'OVER_VEX') {
              events.push(...activateOverVex(board, cmd.towerId, this.state.tick));
            } else if (cmd.power === 'RIFT_SHACKLE') {
              events.push(
                ...activateRiftShackle(board, cmd.x, cmd.y, this.state.tick),
              );
            } else if (cmd.power === 'CATACLYSM') {
              const map = getMapById(board.mapId);
              events.push(...activateCataclysm(board, map, this.state.tick));
            }
          }
          break;
        }
        case 'DEBUG_SMITE_ENEMY': {
          const board = this.state.boards[cmd.boardIndex ?? 0];
          if (board && board.status === 'PLAYING') {
            events.push(
              ...debugSmiteEnemy(board, cmd.enemyId, cmd.damage ?? 45, this.state.tick),
            );
          }
          break;
        }
        case 'RESTART_MATCH':
          events.push(...this.restart(cmd.seed, cmd.options));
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
      events.push(...stepBoardWaves(board, map, this.state.tick, this.rng));
      if (board.status === 'PLAYING') {
        board.stats.runDurationTicks += 1;
      }
      events.push(...stepBoardCombat(board, map, DT, this.state.tick));
      events.push(...stepBoardPathing(board, map, DT, this.state.tick));
      events.push(...stepBoardEconomy(board, this.state.tick));
      events.push(...stepBoardContracts(board, this.state.tick));
      stepBoardPowers(board);
      events.push(...checkVictoryCondition(board, this.state.tick));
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
