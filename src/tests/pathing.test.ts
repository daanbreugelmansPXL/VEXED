import { describe, expect, it } from 'vitest';
import { DT, SimulationLoop, TICK_RATE } from '../sim/core/loop';
import { DEFAULT_MAP } from '../sim/data/maps';

describe('Pathing & SimulationLoop determinism', () => {
  it('uses exact 60Hz fixed timestep', () => {
    expect(TICK_RATE).toBe(60);
    expect(DT).toBe(1 / 60);
  });

  it('produces identical walker positions across two runs with the same seed and tick count', () => {
    const runA = new SimulationLoop(1337);
    const runB = new SimulationLoop(1337);

    for (let i = 0; i < 500; i += 1) {
      runA.stepTick();
      runB.stepTick();
    }

    expect(runA.getState()).toEqual(runB.getState());

    for (let i = 0; i < 750; i += 1) {
      runA.stepTick();
      runB.stepTick();
    }

    expect(runA.getState()).toEqual(runB.getState());
  });

  it('moves the test walker along the 26-tile S-loop at 1.5 tiles/sec and loops cleanly at (11,5)', () => {
    const sim = new SimulationLoop(2026);
    const initialWalker = sim.getState().boards[0]!.entities[0]!;
    expect(initialWalker.x).toBe(0);
    expect(initialWalker.y).toBe(1);
    expect(initialWalker.progress).toBe(0);
    expect(initialWalker.speedTilesPerSec).toBe(1.5);

    // 8 tiles at 1.5 tiles/sec = 320 ticks -> reaches first corner (8,1)
    for (let i = 0; i < 320; i += 1) {
      sim.stepTick();
    }
    const corner1 = sim.getState().boards[0]!.entities[0]!;
    expect(corner1.x).toBeCloseTo(8, 5);
    expect(corner1.y).toBeCloseTo(1, 5);

    // Total path length is 25 segments at 1.5 tiles/sec -> 1000 ticks for full loop
    let loopEvents = 0;
    for (let i = 320; i < 1000; i += 1) {
      const events = sim.stepTick();
      loopEvents += events.filter((e) => e.type === 'WALKER_LOOPED').length;
    }

    const loopedWalker = sim.getState().boards[0]!.entities[0]!;
    expect(loopEvents).toBe(1);
    expect(loopedWalker.loopCount).toBe(1);
    expect(loopedWalker.x).toBeCloseTo(DEFAULT_MAP.spawn.x, 5);
    expect(loopedWalker.y).toBeCloseTo(DEFAULT_MAP.spawn.y, 5);
    expect(loopedWalker.progress).toBeCloseTo(0, 5);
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
