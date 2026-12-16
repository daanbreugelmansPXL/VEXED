import { describe, expect, it } from 'vitest';
import { SimulationLoop } from '../sim/core/loop';
import { DEFAULT_MAP } from '../sim/data/maps';
import { applyEnemyDamage } from '../sim/systems/damage';
import { getEffectiveSpeed } from '../sim/systems/pathing';
import { spawnEnemyOnBoard } from '../sim/systems/waves';

describe('Tower combat mechanics (all 6 attack types, status effects & Boss disable)', () => {
  it('CINDER_SPIRE splashes within 0.7 tiles and applies Scorch (8 DPS for 3.0s) ignoring Armor', () => {
    const sim = new SimulationLoop(10);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';
    board.currentWave = 3;
    board.waveTimerTicks = 1440;
    board.cash = 500;

    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'CINDER_SPIRE', gx: 4, gy: 2 });
    sim.flushCommands();
    const tower = board.towers[0]!;
    tower.targeting = 'CLOSE';

    // Two IRON_HUSKs (50% armor) 0.4 tiles apart near (4, 1) -> inside 0.7 splash
    const { enemy: huskA } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'IRON_HUSK', 1, 1, 4.0);
    const { enemy: huskB } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'IRON_HUSK', 1, 1, 4.4);
    const { enemy: farHusk } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'IRON_HUSK', 1, 1, 6.0);

    // Step 20 ticks so projectile (speed 9.0, distance 1.0) hits both huskA and huskB
    for (let i = 0; i < 20; i += 1) {
      sim.stepTick();
    }

    expect(huskA.scorchRemainingSec).toBeGreaterThan(2.5);
    expect(huskB.scorchRemainingSec).toBeGreaterThan(2.5);
    expect(farHusk.scorchRemainingSec).toBe(0);

    // Impact damage was 26 * (1 - 0.5) = 13 -> HP <= 97, plus pure Scorch DoT (8/s ignoring armor)
    const hpAfterImpactAndBriefDot = huskA.hp;
    expect(hpAfterImpactAndBriefDot).toBeLessThan(97);

    // Step 60 more ticks (1.0s) while keeping tower on cooldown/far, or observe pure 8 DPS burn
    tower.cooldownTicks = 999; // pause direct hits to isolate Scorch DoT
    const hpBefore1sDot = huskA.hp;
    for (let i = 0; i < 60; i += 1) {
      sim.stepTick();
    }
    // 1.0s of 8 DPS pure burn must reduce HP by ~8 (NOT 4)
    expect(hpBefore1sDot - huskA.hp).toBeCloseTo(8, 1);
    expect(tower.totalDamageDealt).toBeGreaterThan(26);
  });

  it('TAR_CENSER applies Drenched (-30% speed for 3.5s) and restores speed when expired', () => {
    const sim = new SimulationLoop(11);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';
    board.currentWave = 1;
    board.waveTimerTicks = 1440;
    board.cash = 500;

    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'TAR_CENSER', gx: 4, gy: 2 });
    sim.flushCommands();
    const tower = board.towers[0]!;

    const { enemy } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 4.0);
    expect(getEffectiveSpeed(enemy)).toBeCloseTo(0.85, 5);

    // Step 25 ticks so tar projectile lands
    for (let i = 0; i < 25; i += 1) {
      sim.stepTick();
    }

    expect(enemy.drenchedRemainingSec).toBeGreaterThan(3.0);
    expect(getEffectiveSpeed(enemy)).toBeCloseTo(0.85 * 0.7, 4);

    // Prevent further shots and let Drenched expire (3.5s = 210 ticks)
    tower.cooldownTicks = 9999;
    for (let i = 0; i < 220; i += 1) {
      sim.stepTick();
    }
    expect(enemy.drenchedRemainingSec).toBe(0);
    expect(getEffectiveSpeed(enemy)).toBeCloseTo(0.85, 5);
  });

  it('SHARD_RAIL fires PIERCE_LINE hitting up to 2 enemies and stopping before a 3rd', () => {
    const sim = new SimulationLoop(12);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';
    board.currentWave = 1;
    board.waveTimerTicks = 1440;
    board.cash = 500;

    // Place SHARD_RAIL directly aligned with row y=1? (4, 1) is PATH, so place at (1, 1)? Wait: (4, 2) -> aim along line,
    // Or place at (9, 1) which is BUILD directly east of horizontal path (0,1)->(8,1)!
    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'SHARD_RAIL', gx: 9, gy: 1 });
    sim.flushCommands();

    // 3 CINDER_BRUTEs lined up along y=1 at x=7.5, 6.5, 5.5
    const { enemy: e1 } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 7.5);
    const { enemy: e2 } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 6.5);
    const { enemy: e3 } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 5.5);
    // Freeze movement by giving 0 speed for clean line check
    e1.baseSpeed = 0;
    e2.baseSpeed = 0;
    e3.baseSpeed = 0;

    // Speed 16.0 tiles/sec -> covers 4.7 tiles in ~18 ticks
    for (let i = 0; i < 20; i += 1) {
      sim.stepTick();
    }

    expect(e1.hp).toBe(240 - 18);
    expect(e2.hp).toBe(240 - 18);
    expect(e3.hp).toBe(240); // PierceCount is 2 -> 3rd enemy untouched
  });

  it('LANTERN_WARD provides True Sight within 3.2 tiles so other towers can target VEIL_STALKER', () => {
    const sim = new SimulationLoop(13);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';
    board.currentWave = 7;
    board.waveTimerTicks = 1440;
    board.cash = 500;

    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'SHARD_RAIL', gx: 4, gy: 2 });
    sim.flushCommands();
    const rail = board.towers[0]!;

    const { enemy: stalker } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'VEIL_STALKER', 7, 1, 4.0);
    stalker.baseSpeed = 0;
    expect(stalker.cloaked).toBe(true);

    // Without Lantern, SHARD_RAIL cannot target cloaked VEIL_STALKER
    for (let i = 0; i < 20; i += 1) {
      sim.stepTick();
    }
    expect(stalker.revealedByTrueSight).toBe(false);
    expect(stalker.hp).toBe(stalker.maxHp);
    expect(rail.totalDamageDealt).toBe(0);

    // Place LANTERN_WARD at (5, 2) -> distance to (4, 1) is sqrt(2) ~ 1.41 <= 3.2
    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'LANTERN_WARD', gx: 5, gy: 2 });
    sim.flushCommands();
    const lantern = board.towers[1]!;

    for (let i = 0; i < 20; i += 1) {
      sim.stepTick();
    }
    expect(stalker.revealedByTrueSight).toBe(true);
    expect(stalker.hp).toBeLessThan(stalker.maxHp);
    expect(rail.totalDamageDealt).toBeGreaterThan(0);

    // If Lantern is disabled, True Sight turns off on next tick
    lantern.disabledTicks = 60;
    sim.stepTick();
    expect(stalker.revealedByTrueSight).toBe(false);
  });

  it('BONE_REAPER cleaves 360 degrees up to MaxTargets = 6', () => {
    const sim = new SimulationLoop(14);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';
    board.currentWave = 1;
    board.waveTimerTicks = 1440;
    board.cash = 500;

    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'BONE_REAPER', gx: 4, gy: 2 });
    sim.flushCommands();

    // Cluster 8 CINDER_BRUTEs within 1.7 tiles of (4, 2)
    const enemies = Array.from({ length: 8 }, (_, idx) => {
      const { enemy } = spawnEnemyOnBoard(
        board,
        DEFAULT_MAP,
        'CINDER_BRUTE',
        1,
        1,
        3.5 + idx * 0.14,
      );
      enemy.baseSpeed = 0;
      return enemy;
    });

    sim.stepTick();

    const damagedCount = enemies.filter((e) => e.hp < e.maxHp).length;
    expect(damagedCount).toBe(6);
  });

  it('HEX_CONDUIT chains up to 3 targets within 1.5 tiles with -15% falloff per jump', () => {
    const sim = new SimulationLoop(15);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';
    board.currentWave = 1;
    board.waveTimerTicks = 1440;
    board.cash = 500;

    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'HEX_CONDUIT', gx: 4, gy: 2 });
    sim.flushCommands();

    const { enemy: e1 } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 5.2);
    const { enemy: e2 } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 4.0);
    const { enemy: e3 } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 2.8);
    // e4 is 2.0 tiles away from e3 (> 1.5 chainRange)
    const { enemy: e4 } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 0.8);
    e1.baseSpeed = 0;
    e2.baseSpeed = 0;
    e3.baseSpeed = 0;
    e4.baseSpeed = 0;

    sim.stepTick();

    expect(240 - e1.hp).toBeCloseTo(16, 4);
    expect(240 - e2.hp).toBeCloseTo(13.6, 4);
    expect(240 - e3.hp).toBeCloseTo(11.56, 4);
    expect(e4.hp).toBe(240);
  });

  it('VEXED_WARDEN disables the closest tower for 180 ticks (3.0s) when crossing a HP threshold', () => {
    const sim = new SimulationLoop(16);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';
    board.currentWave = 15;
    board.cash = 1000;

    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'LANTERN_WARD', gx: 4, gy: 2 });
    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'SHARD_RAIL', gx: 10, gy: 2 });
    sim.flushCommands();

    const nearTower = board.towers[0]!;
    const farTower = board.towers[1]!;

    const { enemy: boss } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'VEXED_WARDEN', 15, 1, 4.0);
    boss.shield = 0;

    // Deal 950 pure damage -> drops Boss below 75% (2700 HP)
    const events = applyEnemyDamage(
      board,
      boss,
      950,
      { pure: true, tick: 1 },
      DEFAULT_MAP,
    );

    expect(
      events.some((e) => e.type === 'TOWER_DISABLED' && e.towerId === nearTower.id),
    ).toBe(true);
    expect(nearTower.disabledTicks).toBe(180);
    expect(farTower.disabledTicks).toBe(0);

    // Near tower cannot fire while disabled; recovers after 180 ticks
    nearTower.cooldownTicks = 0;
    const dmgBefore = nearTower.totalDamageDealt;
    for (let i = 0; i < 10; i += 1) {
      sim.stepTick();
    }
    expect(nearTower.totalDamageDealt).toBe(dmgBefore);
    expect(nearTower.disabledTicks).toBe(170);

    for (let i = 0; i < 170; i += 1) {
      sim.stepTick();
    }
    expect(nearTower.disabledTicks).toBe(0);
  });
});
