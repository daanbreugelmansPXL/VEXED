import { describe, expect, it } from 'vitest';
import { SimulationLoop } from '../sim/core/loop';
import { DEFAULT_MAP } from '../sim/data/maps';
import { canEvolveTower, getEffectiveFireRate, getEffectiveTowerRange } from '../sim/systems/upgrades';
import { spawnEnemyOnBoard } from '../sim/systems/waves';

describe('Tower Evolutions (180 Cash activation & unique Evo effects)', () => {
  it('blocks EVOLVE_TOWER before challenge completion, then evolves for 180 Cash and triggers Ashen Monolith shockwave', () => {
    const sim = new SimulationLoop(200);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';
    board.currentWave = 1;
    board.waveTimerTicks = 1440;
    board.cash = 1000;

    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'CINDER_SPIRE', gx: 4, gy: 2 });
    sim.flushCommands();
    const cinder = board.towers[0]!;

    // Not enough evoProgress
    expect(canEvolveTower(board, cinder.id)).toBe(false);
    sim.enqueueCommand({ type: 'EVOLVE_TOWER', towerId: cinder.id });
    expect(sim.flushCommands().some((e) => e.type === 'TOWER_EVOLVED')).toBe(false);

    // Complete burn-damage challenge (4000)
    cinder.evoProgress = 4000;
    expect(canEvolveTower(board, cinder.id)).toBe(true);
    sim.enqueueCommand({ type: 'EVOLVE_TOWER', towerId: cinder.id });
    const ev = sim.flushCommands();
    expect(ev.some((e) => e.type === 'TOWER_EVOLVED' && e.towerId === cinder.id)).toBe(true);
    expect(cinder.evolved).toBe(true);
    expect(board.cash).toBe(1000 - 130 - 180);
    expect(cinder.totalInvested).toBe(130 + 180);

    // Direct hit on a Vexed enemy triggers Ashen Monolith +45% 1.2t AoE shockwave
    const { enemy: main } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 4.0);
    const { enemy: nearby } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 4.9); // 0.9t away (> 0.7t splash, <= 1.2t shockwave)
    main.baseSpeed = 0;
    nearby.baseSpeed = 0;
    main.vexedRemainingSec = 4.0;
    cinder.targeting = 'CLOSE';

    for (let i = 0; i < 20; i += 1) sim.stepTick();
    expect(nearby.hp).toBeLessThan(240);
  });

  it('Ossuary Maw (Bone Reaper Evo) expands range to 2.1 and pulls enemies 0.5t back every 4th cleave', () => {
    const sim = new SimulationLoop(201);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';
    board.currentWave = 1;
    board.waveTimerTicks = 1440;
    board.cash = 1000;

    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'BONE_REAPER', gx: 4, gy: 2 });
    sim.flushCommands();
    const reaper = board.towers[0]!;
    expect(getEffectiveTowerRange(reaper)).toBe(1.7);

    reaper.evoProgress = 40;
    sim.enqueueCommand({ type: 'EVOLVE_TOWER', towerId: reaper.id });
    sim.flushCommands();
    expect(reaper.evolved).toBe(true);
    expect(getEffectiveTowerRange(reaper)).toBe(2.1);

    const { enemy } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 5.0);
    enemy.baseSpeed = 0;

    // Fire 4 cleaves -> 4th pulls enemy back by 0.5t (5.0 -> 4.5)
    for (let c = 0; c < 4; c += 1) {
      reaper.cooldownTicks = 0;
      sim.stepTick();
    }
    expect(enemy.distanceTraveled).toBeCloseTo(4.5, 4);
  });

  it('Sovereign Rift (Hex Conduit Evo) grants +25% speed tether to nearest ally and triggers mini-Cataclysm on 5th chain', () => {
    const sim = new SimulationLoop(202);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';
    board.currentWave = 1;
    board.waveTimerTicks = 1440;
    board.cash = 1000;

    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'HEX_CONDUIT', gx: 4, gy: 2 });
    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'SHARD_RAIL', gx: 6, gy: 2 });
    sim.flushCommands();
    const hex = board.towers[0]!;
    const rail = board.towers[1]!;

    hex.evoProgress = 50;
    sim.enqueueCommand({ type: 'EVOLVE_TOWER', towerId: hex.id });
    sim.flushCommands();

    expect(getEffectiveFireRate(board, hex)).toBeCloseTo(1.0 * 1.25, 5);
    expect(getEffectiveFireRate(board, rail)).toBeCloseTo(1.4 * 1.25, 5);

    const { enemy: target } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'GILDED_HUSK', 10, 1, 4.0);
    const { enemy: near } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 5.3); // 1.3t away
    target.baseSpeed = 0;
    near.baseSpeed = 0;
    rail.cooldownTicks = 9999;
    hex.targeting = 'CLOSE';

    // 5th chain triggers 60 pure AoE mini-Cataclysm in 1.5t around primary target
    for (let c = 0; c < 5; c += 1) {
      hex.cooldownTicks = 0;
      const ev = sim.stepTick();
      if (c === 4) {
        expect(
          ev.some((e) => e.type === 'GROUND_PULSE' && e.kind === 'MINI_CATACLYSM'),
        ).toBe(true);
      }
    }
    expect(240 - near.hp).toBeGreaterThanOrEqual(59.9);
  });
});
