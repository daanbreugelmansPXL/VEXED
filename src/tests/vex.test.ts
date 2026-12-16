import { describe, expect, it } from 'vitest';
import { SimulationLoop } from '../sim/core/loop';
import { DEFAULT_MAP } from '../sim/data/maps';
import { applyEnemyDamage } from '../sim/systems/damage';
import { applyTowerMark } from '../sim/systems/vex';
import { spawnEnemyOnBoard } from '../sim/systems/waves';

describe('VEXED Status, +30% Crit & Death Cascade', () => {
  it('requires 2 unique tower-type marks within 3.0s to trigger VEXED and +30% crit damage', () => {
    const sim = new SimulationLoop(1);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';
    board.currentWave = 1;
    board.waveTimerTicks = 1440;
    board.cash = 1000;

    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'LANTERN_WARD', gx: 4, gy: 2 });
    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'SHARD_RAIL', gx: 5, gy: 2 });
    sim.flushCommands();

    const lantern = board.towers[0]!;
    const rail = board.towers[1]!;

    const { enemy } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 4.0);
    enemy.baseSpeed = 0;

    // First mark: LANTERN_WARD only -> NOT Vexed
    let events = applyTowerMark(board, enemy, 'LANTERN_WARD', lantern.id, 1);
    expect(events.some((e) => e.type === 'VEX_TRIGGERED')).toBe(false);
    expect(enemy.vexedRemainingSec).toBe(0);
    expect(lantern.vexTriggers).toBe(0);

    // Same tower type again -> still NOT Vexed
    events = applyTowerMark(board, enemy, 'LANTERN_WARD', lantern.id, 2);
    expect(enemy.vexedRemainingSec).toBe(0);

    // Non-Vexed hit -> no crit
    let dmgEvents = applyEnemyDamage(board, enemy, 10, { sourceTowerId: lantern.id, tick: 2 }, DEFAULT_MAP);
    const dmgEv1 = dmgEvents.find((e) => e.type === 'ENEMY_DAMAGED');
    expect(dmgEv1?.type === 'ENEMY_DAMAGED' && dmgEv1.isVexCrit).toBe(false);
    expect(enemy.hp).toBe(230);

    // Second unique tower type (SHARD_RAIL) -> triggers VEXED!
    events = applyTowerMark(board, enemy, 'SHARD_RAIL', rail.id, 3);
    expect(events.some((e) => e.type === 'VEX_TRIGGERED')).toBe(true);
    expect(enemy.vexedRemainingSec).toBeCloseTo(4.0, 5);
    expect(enemy.vexCascadeDepth).toBe(0);
    expect(rail.vexTriggers).toBe(1);

    // Direct hit while Vexed -> +30% crit (20 * 1.30 = 26)
    dmgEvents = applyEnemyDamage(board, enemy, 20, { sourceTowerId: rail.id, tick: 3 }, DEFAULT_MAP);
    const dmgEv2 = dmgEvents.find((e) => e.type === 'ENEMY_DAMAGED');
    expect(dmgEv2?.type === 'ENEMY_DAMAGED' && dmgEv2.isVexCrit).toBe(true);
    expect(enemy.hp).toBeCloseTo(230 - 26, 4);

    // DoT damage does NOT trigger VEXED crit even when Vexed
    dmgEvents = applyEnemyDamage(
      board,
      enemy,
      10,
      { pure: true, isDot: true, sourceTowerId: rail.id, tick: 4 },
      DEFAULT_MAP,
    );
    const dotEv = dmgEvents.find((e) => e.type === 'ENEMY_DAMAGED');
    expect(dotEv?.type === 'ENEMY_DAMAGED' && dotEv.isVexCrit).toBe(false);
    expect(enemy.hp).toBeCloseTo(230 - 26 - 10, 4);
  });

  it('grants +2 Vex (+2.2 on Conduit) on VEXED death and cascades 15% Max HP up to 3 targets & max 2 hops', () => {
    const sim = new SimulationLoop(2);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';
    board.currentWave = 1;
    board.cash = 1000;
    board.vex = 10;

    // Conduit tower at (5, 2)
    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'SHARD_RAIL', gx: 5, gy: 2 });
    sim.flushCommands();
    const conduitTower = board.towers[0]!;
    expect(conduitTower.onConduit).toBe(true);

    const { enemy: primary } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 4.0);
    primary.vexedRemainingSec = 4.0;
    primary.vexCascadeDepth = 0;

    // 4 nearby targets within 1.4 tiles -> only 3 nearest should be hit
    const { enemy: n1 } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 4.3);
    const { enemy: n2 } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 4.6);
    const { enemy: n3 } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 4.9);
    const { enemy: n4 } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 5.2);

    const events = applyEnemyDamage(
      board,
      primary,
      500,
      { pure: true, sourceTowerId: conduitTower.id, tick: 5 },
      DEFAULT_MAP,
    );

    // +2.2 Vex from Conduit kill
    expect(board.vex).toBeCloseTo(12.2, 5);

    const detonateEv = events.find((e) => e.type === 'VEX_DETONATED');
    expect(detonateEv).toBeDefined();
    if (detonateEv?.type === 'VEX_DETONATED') {
      expect(detonateEv.spreadTargetIds).toHaveLength(3);
      expect(detonateEv.hopDepth).toBe(1);
    }

    // 15% of 240 = 36 pure damage
    expect(n1.hp).toBeCloseTo(240 - 36, 4);
    expect(n2.hp).toBeCloseTo(240 - 36, 4);
    expect(n3.hp).toBeCloseTo(240 - 36, 4);
    expect(n4.hp).toBe(240);

    expect(n1.vexedRemainingSec).toBeGreaterThanOrEqual(2.5);
    expect(n1.vexCascadeDepth).toBe(1);

    // Hop 2 death -> still cascades to Hop 2 (vexCascadeDepth = 2)
    const hop2Events = applyEnemyDamage(
      board,
      n1,
      500,
      { pure: true, tick: 6 },
      DEFAULT_MAP,
    );
    expect(hop2Events.some((e) => e.type === 'VEX_DETONATED')).toBe(true);
    expect(n2.vexCascadeDepth).toBe(2);

    // Hop 2 enemy dying (vexCascadeDepth === 2) must NOT detonate again
    const hop3Events = applyEnemyDamage(
      board,
      n2,
      500,
      { pure: true, tick: 7 },
      DEFAULT_MAP,
    );
    expect(hop3Events.some((e) => e.type === 'VEX_DETONATED')).toBe(false);
  });
});
