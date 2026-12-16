import { describe, expect, it } from 'vitest';
import { SimulationLoop } from '../sim/core/loop';
import { DEFAULT_MAP } from '../sim/data/maps';
import { getEffectiveSpeed } from '../sim/systems/pathing';
import { spawnEnemyOnBoard } from '../sim/systems/waves';

describe('Vex Powers (Q Over-Vex, W Rift Shackle, E Cataclysm)', () => {
  it('OVER_VEX boosts attack speed 2.2x with forced crits for 300 ticks, then triggers 150-tick Overheat lockout', () => {
    const sim = new SimulationLoop(20);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';
    board.currentWave = 1;
    board.waveTimerTicks = 1440;
    board.cash = 1000;
    board.vex = 50;

    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'LANTERN_WARD', gx: 4, gy: 2 });
    sim.flushCommands();
    const tower = board.towers[0]!;

    sim.enqueueCommand({ type: 'ACTIVATE_POWER', power: 'OVER_VEX', towerId: tower.id });
    let events = sim.flushCommands();
    expect(events.some((e) => e.type === 'POWER_ACTIVATED' && e.power === 'OVER_VEX')).toBe(
      true,
    );
    expect(board.vex).toBe(15); // 50 - 35
    expect(board.powerCooldowns.OVER_VEX).toBe(720);
    expect(tower.overVexTicks).toBe(300);

    const { enemy } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'GILDED_HUSK', 10, 1, 4.0);
    enemy.baseSpeed = 0;

    // First shot on tick 1 should be forced VEX crit: 7 * 1.30 * (1 - 0.25 armor) = 6.825
    events = sim.stepTick();
    const dmgEv = events.find((e) => e.type === 'ENEMY_DAMAGED');
    expect(dmgEv?.type === 'ENEMY_DAMAGED' && dmgEv.isVexCrit).toBe(true);
    expect(dmgEv?.type === 'ENEMY_DAMAGED' && dmgEv.hpDamage).toBeCloseTo(6.825, 4);
    // Cooldown at 2.2x fireRate (2.5 * 2.2 = 5.5/s -> ~11 ticks instead of 24)
    expect(tower.cooldownTicks).toBeLessThanOrEqual(12);

    // Step remaining 299 ticks -> transitions to OVERHEAT (150 ticks)
    let overheated = false;
    for (let i = 0; i < 299; i += 1) {
      const ev = sim.stepTick();
      if (ev.some((e) => e.type === 'TOWER_OVERHEATED' && e.towerId === tower.id)) {
        overheated = true;
      }
    }
    expect(overheated).toBe(true);
    expect(tower.overVexTicks).toBe(0);
    expect(tower.overheatTicks).toBe(150);

    // During Overheat, tower must NOT fire
    const dmgDuringOverheatStart = tower.totalDamageDealt;
    for (let i = 0; i < 150; i += 1) {
      sim.stepTick();
    }
    expect(tower.totalDamageDealt).toBeCloseTo(dmgDuringOverheatStart, 5);
    expect(tower.overheatTicks).toBe(0);

    // On next tick, tower resumes firing
    sim.stepTick();
    expect(tower.totalDamageDealt).toBeGreaterThan(dmgDuringOverheatStart);
  });

  it('RIFT_SHACKLE applies Vexed (4.0s), -45% slow (3.5s) and permanent uncloak within 2.2 tiles', () => {
    const sim = new SimulationLoop(21);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';
    board.currentWave = 7;
    board.waveTimerTicks = 1440;
    board.vex = 50;

    const { enemy: stalker } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'VEIL_STALKER', 7, 1, 4.0);
    const { enemy: farBrute } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 8.0);

    sim.enqueueCommand({ type: 'ACTIVATE_POWER', power: 'RIFT_SHACKLE', x: 4.5, y: 1.0 });
    const events = sim.flushCommands();

    expect(
      events.some((e) => e.type === 'POWER_ACTIVATED' && e.power === 'RIFT_SHACKLE'),
    ).toBe(true);
    expect(events.some((e) => e.type === 'ENEMY_UNCLOAKED')).toBe(true);
    expect(board.vex).toBe(5); // 50 - 45
    expect(board.powerCooldowns.RIFT_SHACKLE).toBe(960);

    expect(stalker.vexedRemainingSec).toBeCloseTo(4.0, 5);
    expect(stalker.shackleRemainingSec).toBeCloseTo(3.5, 5);
    expect(stalker.cloaked).toBe(false);
    expect(stalker.permanentlyUncloaked).toBe(true);
    expect(getEffectiveSpeed(stalker)).toBeCloseTo(1.65 * 0.55, 4);

    // Far enemy untouched
    expect(farBrute.vexedRemainingSec).toBe(0);
    expect(farBrute.shackleRemainingSec).toBe(0);
  });

  it('CATACLYSM refuses when 0 Vexed, then deals 120 + 18% Max HP pure damage and 1.0s stun to all Vexed enemies', () => {
    const sim = new SimulationLoop(22);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';
    board.currentWave = 1;
    board.waveTimerTicks = 1440;
    board.vex = 90;

    const { enemy: e1 } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 4.0);
    const { enemy: e2 } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'IRON_HUSK', 1, 1, 6.0);

    // 0 Vexed -> rejected
    sim.enqueueCommand({ type: 'ACTIVATE_POWER', power: 'CATACLYSM' });
    let events = sim.flushCommands();
    expect(events.some((e) => e.type === 'POWER_ACTIVATED')).toBe(false);
    expect(board.vex).toBe(90);

    // Make e1 Vexed, leave e2 non-Vexed
    e1.vexedRemainingSec = 4.0;

    sim.enqueueCommand({ type: 'ACTIVATE_POWER', power: 'CATACLYSM' });
    events = sim.flushCommands();
    expect(events.some((e) => e.type === 'POWER_ACTIVATED' && e.power === 'CATACLYSM')).toBe(
      true,
    );
    expect(board.vex).toBe(15); // 90 - 75
    expect(board.powerCooldowns.CATACLYSM).toBe(1500);

    // e1 took 120 + 0.18 * 240 = 163.2 pure dmg (no Vex crit) and 1.0s stun
    expect(e1.hp).toBeCloseTo(240 - (120 + 0.18 * 240), 4);
    expect(e1.stunRemainingSec).toBeCloseTo(1.0, 5);
    expect(e2.hp).toBe(110);

    // Step 30 ticks -> stunned e1 must not move, e2 moves
    const e1StartDist = e1.distanceTraveled;
    const e2StartDist = e2.distanceTraveled;
    for (let i = 0; i < 30; i += 1) {
      sim.stepTick();
    }
    expect(e1.distanceTraveled).toBe(e1StartDist);
    expect(e2.distanceTraveled).toBeGreaterThan(e2StartDist);
  });
});
