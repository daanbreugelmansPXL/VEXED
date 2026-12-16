import { describe, expect, it } from 'vitest';
import { DT, SimulationLoop, TICK_RATE } from '../sim/core/loop';
import { DEFAULT_MAP } from '../sim/data/maps';
import { samplePathAtDistance } from '../sim/systems/pathing';
import { spawnEnemyOnBoard } from '../sim/systems/waves';

describe('Pathing, Cloaking, Leaks & SimulationLoop determinism', () => {
  it('uses exact 60Hz fixed timestep', () => {
    expect(TICK_RATE).toBe(60);
    expect(DT).toBe(1 / 60);
  });

  it('produces identical MatchState across two runs with identical seed and commands', () => {
    const runA = new SimulationLoop(1337);
    const runB = new SimulationLoop(1337);

    runA.enqueueCommand({ type: 'CALL_WAVE_EARLY' });
    runB.enqueueCommand({ type: 'CALL_WAVE_EARLY' });
    runA.flushCommands();
    runB.flushCommands();

    for (let i = 0; i < 600; i += 1) {
      if (i === 120) {
        runA.enqueueCommand({ type: 'TRIGGER_TITHE' });
        runB.enqueueCommand({ type: 'TRIGGER_TITHE' });
        runA.flushCommands();
        runB.flushCommands();
      }
      runA.stepTick();
      runB.stepTick();
    }

    expect(runA.getState()).toEqual(runB.getState());
  });

  it('samples waypoints along the 26-tile S-loop accurately from Spawn (0,1) to Exit (11,5)', () => {
    const start = samplePathAtDistance(DEFAULT_MAP.waypoints, 0);
    expect(start.x).toBe(0);
    expect(start.y).toBe(1);

    const corner1 = samplePathAtDistance(DEFAULT_MAP.waypoints, 8);
    expect(corner1.x).toBeCloseTo(8, 5);
    expect(corner1.y).toBeCloseTo(1, 5);

    const end = samplePathAtDistance(DEFAULT_MAP.waypoints, DEFAULT_MAP.totalPathLength);
    expect(end.x).toBeCloseTo(11, 5);
    expect(end.y).toBeCloseTo(5, 5);
  });

  it('automatically uncloaks VEIL_STALKER when remaining distance to Exit is <= 2.0 tiles', () => {
    const sim = new SimulationLoop(101);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';
    board.currentWave = 7;
    board.waveTimerTicks = 1440;

    // Place 2.5 tiles before Exit
    const startDist = DEFAULT_MAP.totalPathLength - 2.5;
    const { enemy } = spawnEnemyOnBoard(
      board,
      DEFAULT_MAP,
      'VEIL_STALKER',
      7,
      1,
      startDist,
    );
    expect(enemy.cloaked).toBe(true);

    // Speed is 1.65 tiles/sec -> 0.5 tiles takes ~18.2 ticks; step 20 ticks
    let uncloakedEvents = 0;
    for (let i = 0; i < 20; i += 1) {
      const ev = sim.stepTick();
      uncloakedEvents += ev.filter((e) => e.type === 'ENEMY_UNCLOAKED').length;
    }

    expect(uncloakedEvents).toBe(1);
    expect(enemy.cloaked).toBe(false);
  });

  it('deducts leakDamage at Exit and ends match in DEFEAT when HP reaches 0', () => {
    const sim = new SimulationLoop(202);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';
    board.currentWave = 15;
    board.hp = 10;

    // Spawn VEXED_WARDEN (leakDamage: 10, speed: 0.55 -> ~0.00917 tiles/tick) right before Exit
    spawnEnemyOnBoard(
      board,
      DEFAULT_MAP,
      'VEXED_WARDEN',
      15,
      1,
      DEFAULT_MAP.totalPathLength - 0.005,
    );

    const events = sim.stepTick();
    expect(board.hp).toBe(0);
    expect(board.status).toBe('DEFEAT');
    expect(events.some((e) => e.type === 'ENEMY_LEAKED')).toBe(true);
    expect(
      events.some((e) => e.type === 'MATCH_ENDED' && e.status === 'DEFEAT'),
    ).toBe(true);
  });

  it('respects pause state and 1x / 2x speed multiplier', () => {
    const sim = new SimulationLoop(77);

    sim.advance(0.1); // 6 ticks at 1x
    expect(sim.getState().tick).toBe(6);

    sim.enqueueCommand({ type: 'SET_PAUSE', paused: true });
    sim.advance(0.2);
    expect(sim.getState().paused).toBe(true);
    expect(sim.getState().tick).toBe(6);

    sim.enqueueCommand({ type: 'SET_PAUSE', paused: false });
    sim.enqueueCommand({ type: 'SET_SPEED', speed: 2 });
    sim.advance(0.1); // 0.2s effective = 12 ticks at 2x
    expect(sim.getState().paused).toBe(false);
    expect(sim.getState().speed).toBe(2);
    expect(sim.getState().tick).toBe(18);
  });
});
