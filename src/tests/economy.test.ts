import { describe, expect, it } from 'vitest';
import { SimulationLoop } from '../sim/core/loop';

describe('Economy loop, Soul Tithe & Early Call', () => {
  it('initializes in PREP state with exact Commit #2 defaults', () => {
    const sim = new SimulationLoop(1337);
    const board = sim.getState().boards[0]!;

    expect(board.status).toBe('PREP');
    expect(board.currentWave).toBe(0);
    expect(board.maxWaves).toBe(15);
    expect(board.waveTimerTicks).toBe(480);
    expect(board.ecoTimerTicks).toBe(360);
    expect(board.titheCooldownTicks).toBe(0);
    expect(board.cash).toBe(260);
    expect(board.eco).toBe(40);
    expect(board.vex).toBe(25);
    expect(board.maxVex).toBe(100);
    expect(board.hp).toBe(20);
    expect(board.maxHp).toBe(20);
    expect(board.enemies).toHaveLength(0);
  });

  it('does not trigger Eco ticks during PREP, then fires every 360 ticks during PLAYING', () => {
    const sim = new SimulationLoop(1337);

    // Run 479 ticks in PREP -> still PREP, no eco tick
    for (let i = 0; i < 479; i += 1) {
      const ev = sim.stepTick();
      expect(ev.some((e) => e.type === 'ECO_TICK')).toBe(false);
    }
    expect(sim.getState().boards[0]!.status).toBe('PREP');
    expect(sim.getState().boards[0]!.cash).toBe(260);

    // Tick 480 transitions PREP -> PLAYING (Wave 1), ecoTimerTicks becomes 359
    sim.stepTick();
    expect(sim.getState().boards[0]!.status).toBe('PLAYING');
    expect(sim.getState().boards[0]!.currentWave).toBe(1);
    expect(sim.getState().boards[0]!.ecoTimerTicks).toBe(359);

    // Step 359 more ticks -> exact 360 PLAYING ticks triggers ECO_TICK
    let ecoEvents = 0;
    for (let i = 0; i < 359; i += 1) {
      const ev = sim.stepTick();
      ecoEvents += ev.filter((e) => e.type === 'ECO_TICK').length;
    }

    const board = sim.getState().boards[0]!;
    expect(ecoEvents).toBe(1);
    expect(board.cash).toBe(300); // 260 + 40
    expect(board.ecoTimerTicks).toBe(360);
  });

  it('accumulates passive Vex at +1/sec only while enemies are alive, capped at 100', () => {
    const sim = new SimulationLoop(42);
    // Start Wave 1 immediately
    sim.enqueueCommand({ type: 'CALL_WAVE_EARLY' });
    sim.flushCommands();

    const startVex = sim.getState().boards[0]!.vex;
    expect(startVex).toBe(25);

    // Step 1 tick -> Wave 1 first ASH_SKITTER spawns at delay 0, so enemies.length > 0
    sim.stepTick();
    expect(sim.getState().boards[0]!.enemies.length).toBeGreaterThan(0);

    // Step 59 more ticks (60 ticks total = 1.0s)
    for (let i = 0; i < 59; i += 1) {
      sim.stepTick();
    }
    expect(sim.getState().boards[0]!.vex).toBeCloseTo(26, 5);
  });

  it('enforces Soul Tithe rules (status, cash >= 60, 4s cooldown) and spawns 3 TITHE_WISPs', () => {
    const sim = new SimulationLoop(99);

    // Blocked during PREP
    sim.enqueueCommand({ type: 'TRIGGER_TITHE' });
    let events = sim.flushCommands();
    expect(events.some((e) => e.type === 'TITHE_TRIGGERED')).toBe(false);
    expect(sim.getState().boards[0]!.cash).toBe(260);

    // Start Wave 1
    sim.enqueueCommand({ type: 'CALL_WAVE_EARLY' });
    sim.flushCommands();

    // Valid Soul Tithe
    sim.enqueueCommand({ type: 'TRIGGER_TITHE' });
    events = sim.flushCommands();
    expect(events.some((e) => e.type === 'TITHE_TRIGGERED')).toBe(true);

    const board = sim.getState().boards[0]!;
    expect(board.cash).toBe(200);
    expect(board.eco).toBe(52);
    expect(board.titheCooldownTicks).toBe(240);

    // Blocked while on cooldown
    sim.enqueueCommand({ type: 'TRIGGER_TITHE' });
    events = sim.flushCommands();
    expect(events.some((e) => e.type === 'TITHE_TRIGGERED')).toBe(false);

    // Step 45 ticks (> 2 * 21 ticks = 42 ticks): all 3 TITHE_WISPs should have spawned
    for (let i = 0; i < 45; i += 1) {
      sim.stepTick();
    }
    const wisps = sim.getState().boards[0]!.enemies.filter((e) => e.type === 'TITHE_WISP');
    expect(wisps.length).toBe(3);

    // Step remaining 195 ticks -> cooldown reaches 0
    for (let i = 0; i < 195; i += 1) {
      sim.stepTick();
    }
    expect(sim.getState().boards[0]!.titheCooldownTicks).toBe(0);
  });

  it('blocks Early Call while wave is still spawning, then grants bonus Cash and +8 Vex once wave spawns finish', () => {
    const sim = new SimulationLoop(555);

    // During PREP: starts Wave 1 with 0 bonus
    sim.enqueueCommand({ type: 'CALL_WAVE_EARLY' });
    let events = sim.flushCommands();
    expect(sim.getState().boards[0]!.currentWave).toBe(1);
    expect(sim.getState().boards[0]!.cash).toBe(260);
    expect(sim.getState().boards[0]!.vex).toBe(25);

    // Wave 1 has 12 ASH_SKITTER at 0.65s interval -> last spawns at round(11 * 0.65 * 60) = 429 ticks.
    // At tick 100, wave is still spawning -> Early Call must be blocked.
    for (let i = 0; i < 100; i += 1) {
      sim.stepTick();
    }
    sim.enqueueCommand({ type: 'CALL_WAVE_EARLY' });
    events = sim.flushCommands();
    expect(events.some((e) => e.type === 'WAVE_CALLED_EARLY')).toBe(false);
    expect(sim.getState().boards[0]!.currentWave).toBe(1);

    // Advance past tick 430 so all Wave 1 WAVE spawns are drained
    for (let i = 0; i < 340; i += 1) {
      sim.stepTick();
    }
    const beforeBoard = sim.getState().boards[0]!;
    const expectedBonus = Math.round(5 + (beforeBoard.waveTimerTicks / 60) * 0.6);
    const cashBefore = beforeBoard.cash;
    const vexBefore = beforeBoard.vex;

    sim.enqueueCommand({ type: 'CALL_WAVE_EARLY' });
    events = sim.flushCommands();
    const calledEvent = events.find((e) => e.type === 'WAVE_CALLED_EARLY');
    expect(calledEvent).toBeDefined();

    const afterBoard = sim.getState().boards[0]!;
    expect(afterBoard.currentWave).toBe(2);
    expect(afterBoard.cash).toBe(cashBefore + expectedBonus);
    expect(afterBoard.vex).toBeCloseTo(Math.min(100, vexBefore + 8), 5);
  });
});
