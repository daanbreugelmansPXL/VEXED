import { describe, expect, it } from 'vitest';
import { SimulationLoop } from '../sim/core/loop';
import { DEFAULT_MAP } from '../sim/data/maps';
import { previewChemistryAt } from '../sim/systems/chemistry';
import { spawnEnemyOnBoard } from '../sim/systems/waves';

describe('Chemistry Synergies (4 combos, Conduit bonus, ICD & Preview)', () => {
  it('creates links only for adjacent (<= 1.5t) compatible towers, previews pre-placement, and cleans up on sell', () => {
    const sim = new SimulationLoop(10);
    const board = sim.getState().boards[0]!;
    board.cash = 2000;

    // Place TAR_CENSER at (5, 2) [CONDUIT]
    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'TAR_CENSER', gx: 5, gy: 2 });
    sim.flushCommands();

    // Pre-placement preview for CINDER_SPIRE at orthogonal neighbor (4, 2) (dist = 1 <= 1.5)
    const adjPreview = previewChemistryAt(board, DEFAULT_MAP, 'CINDER_SPIRE', 4, 2);
    expect(adjPreview).toHaveLength(1);
    expect(adjPreview[0]!.kind).toBe('IGNITE_OIL');
    expect(adjPreview[0]!.hasConduit).toBe(true);

    // Too far at (3, 2) (dist = 2)
    expect(previewChemistryAt(board, DEFAULT_MAP, 'CINDER_SPIRE', 3, 2)).toHaveLength(0);

    // Place CINDER_SPIRE at (4, 2) -> creates IGNITE_OIL link
    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'CINDER_SPIRE', gx: 4, gy: 2 });
    sim.flushCommands();
    expect(board.chemistryLinks).toHaveLength(1);
    expect(board.chemistryLinks[0]!.kind).toBe('IGNITE_OIL');
    expect(board.chemistryLinks[0]!.hasConduit).toBe(true);

    // Also verify diagonal adjacency (<= 1.5t): (1, 2) and (2, 3) are both BUILD, dist = sqrt(2)
    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'LANTERN_WARD', gx: 1, gy: 2 });
    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'SHARD_RAIL', gx: 2, gy: 3 });
    sim.flushCommands();
    expect(board.chemistryLinks.some((l) => l.kind === 'PRISM_SHATTER')).toBe(true);

    // Sell TAR_CENSER -> IGNITE_OIL link removed
    sim.enqueueCommand({ type: 'SELL_TOWER', towerId: board.towers[0]!.id });
    sim.flushCommands();
    expect(board.chemistryLinks.some((l) => l.kind === 'IGNITE_OIL')).toBe(false);
  });

  it('IGNITE_OIL detonates Drenched enemies for 35 (+15% Conduit) AoE, clears Drenched, applies Hellfire (22 DPS, 3.0s) & enforces 60t Vex ICD', () => {
    const sim = new SimulationLoop(11);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';
    board.currentWave = 1;
    board.waveTimerTicks = 1440;
    board.cash = 2000;
    board.vex = 0;

    // TAR_CENSER on CONDUIT (5,2), CINDER_SPIRE next to it at (4,2)
    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'TAR_CENSER', gx: 5, gy: 2 });
    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'CINDER_SPIRE', gx: 4, gy: 2 });
    sim.flushCommands();
    const tar = board.towers[0]!;
    const cinder = board.towers[1]!;
    tar.cooldownTicks = 999; // manual Drenched setup for deterministic timing
    cinder.targeting = 'CLOSE'; // target drenched e1 at (4,1) directly below (4,2)

    const { enemy: e1 } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 4.0);
    const { enemy: e2 } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 5.0);
    e1.baseSpeed = 0;
    e2.baseSpeed = 0;
    e1.drenchedRemainingSec = 3.5;
    e1.drenchedSlowFactor = 0.3;

    let procCount = 0;
    for (let i = 0; i < 20; i += 1) {
      const ev = sim.stepTick();
      procCount += ev.filter((e) => e.type === 'CHEMISTRY_PROC' && e.kind === 'IGNITE_OIL').length;
    }

    expect(procCount).toBe(1);
    // Drenched cleared on hit enemy
    expect(e1.drenchedRemainingSec).toBe(0);
    // Hellfire applied to both e1 and e2 (within 1.3t AoE)
    expect(e1.hellfireRemainingSec).toBeGreaterThan(2.5);
    expect(e2.hellfireRemainingSec).toBeGreaterThan(2.5);
    expect(e1.hellfireDps).toBe(22);

    // Conduit link awards +4.4 Vex on first proc
    expect(board.vex).toBeGreaterThanOrEqual(4.4);

    // e2 took 35 * 1.15 = 40.25 AoE + Hellfire ticks (no direct splash since 1.0t > 0.7t)
    expect(240 - e2.hp).toBeGreaterThan(40);

    // Re-apply Drenched and fire again within 60 ticks -> Vex ICD blocks second +4.4 Vex (only +20/60 passive Vex)
    const vexAfterFirst = board.vex;
    e1.drenchedRemainingSec = 3.5;
    e1.drenchedSlowFactor = 0.3;
    cinder.cooldownTicks = 0;
    for (let i = 0; i < 20; i += 1) {
      sim.stepTick();
    }
    expect(board.vex).toBeCloseTo(vexAfterFirst + 20 / 60, 4);
  });

  it('PRISM_SHATTER spawns 2 extra micro-shards (55% dmg) when linked SHARD_RAIL fires', () => {
    const sim = new SimulationLoop(12);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';
    board.currentWave = 1;
    board.waveTimerTicks = 1440;
    board.cash = 2000;

    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'LANTERN_WARD', gx: 4, gy: 2 });
    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'SHARD_RAIL', gx: 5, gy: 2 }); // CONDUIT -> +15%
    sim.flushCommands();
    board.towers[0]!.cooldownTicks = 999; // isolate SHARD_RAIL + PRISM_SHATTER

    const { enemy: primary } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 5.0);
    const { enemy: wraith } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'AEGIS_WRAITH', 1, 1, 2.5);
    const { enemy: stalker } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'VEIL_STALKER', 7, 1, 3.0);
    primary.baseSpeed = 0;
    wraith.baseSpeed = 0;
    stalker.baseSpeed = 0;

    const events = sim.stepTick();
    const prismEv = events.find(
      (e) => e.type === 'CHEMISTRY_PROC' && e.kind === 'PRISM_SHATTER',
    );
    expect(prismEv).toBeDefined();

    // Micro-shard damage = 18 * 0.55 * 1.15 = 11.385
    expect(wraith.maxShield - wraith.shield).toBeCloseTo(18 * 0.55 * 1.15, 3);
    expect(stalker.maxHp - stalker.hp).toBeCloseTo(18 * 0.55 * 1.15, 3);
  });

  it('CURSED_HARVEST triggers free 3-jump pure chain (18 dmg) from HEX_CONDUIT when BONE_REAPER cleaves a Vexed enemy', () => {
    const sim = new SimulationLoop(13);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';
    board.currentWave = 1;
    board.waveTimerTicks = 1440;
    board.cash = 2000;

    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'BONE_REAPER', gx: 4, gy: 2 });
    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'HEX_CONDUIT', gx: 3, gy: 2 });
    sim.flushCommands();
    board.towers[1]!.cooldownTicks = 999; // disable normal HEX_CONDUIT shot

    const { enemy: e1 } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 4.0);
    // e2 at 5.4 is > 1.7t from (4,2) (outside BONE_REAPER cleave), <= 1.5t from e1
    const { enemy: e2 } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'IRON_HUSK', 1, 1, 5.4);
    const { enemy: e3 } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'IRON_HUSK', 1, 1, 6.8);
    e1.baseSpeed = 0;
    e2.baseSpeed = 0;
    e3.baseSpeed = 0;
    e1.vexedRemainingSec = 4.0;

    const events = sim.stepTick();
    expect(
      events.some((e) => e.type === 'CHEMISTRY_PROC' && e.kind === 'CURSED_HARVEST'),
    ).toBe(true);

    // e2 and e3 (outside BONE_REAPER 1.7t range) got hit by 18 pure chain (ignore 50% armor) + 30% VEXED? No, e2/e3 aren't Vexed, so 18 pure
    expect(e2.maxHp - e2.hp).toBeCloseTo(18, 4);
    expect(e3.maxHp - e3.hp).toBeCloseTo(18, 4);
  });

  it('VOLATILE_MIRE expands HEX_CONDUIT chain to 5 targets and 1.8t jump range on Drenched enemies', () => {
    const sim = new SimulationLoop(14);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';
    board.currentWave = 1;
    board.waveTimerTicks = 1440;
    board.cash = 2000;

    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'TAR_CENSER', gx: 4, gy: 2 });
    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'HEX_CONDUIT', gx: 3, gy: 2 });
    sim.flushCommands();
    board.towers[0]!.cooldownTicks = 999;
    board.towers[1]!.targeting = 'LAST'; // targets idx=0 at 1.0 -> chains 0->1->2->3->4

    // 5 enemies spaced 1.7 tiles apart (> 1.5 normal chainRange, <= 1.8 VOLATILE_MIRE range)
    const enemies = Array.from({ length: 5 }, (_, idx) => {
      const { enemy } = spawnEnemyOnBoard(
        board,
        DEFAULT_MAP,
        'CINDER_BRUTE',
        1,
        1,
        1.0 + idx * 1.7,
      );
      enemy.baseSpeed = 0;
      return enemy;
    });
    // Drench the primary target (idx=0 at 1.0)
    enemies[0]!.drenchedRemainingSec = 3.5;
    enemies[0]!.drenchedSlowFactor = 0.3;

    const events = sim.stepTick();
    expect(
      events.some((e) => e.type === 'CHEMISTRY_PROC' && e.kind === 'VOLATILE_MIRE'),
    ).toBe(true);

    const hitCount = enemies.filter((e) => e.hp < e.maxHp).length;
    expect(hitCount).toBe(5);
  });
});
