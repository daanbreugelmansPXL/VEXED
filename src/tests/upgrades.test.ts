import { describe, expect, it } from 'vitest';
import { SimulationLoop } from '../sim/core/loop';
import { DEFAULT_MAP } from '../sim/data/maps';
import { getSellRefund } from '../sim/systems/towers';
import { canUpgradeTower, getEffectiveFireRate } from '../sim/systems/upgrades';
import { spawnEnemyOnBoard } from '../sim/systems/waves';

describe('2-1 Crosspath Upgrades & Core Upgrade Effects', () => {
  it('enforces strict 2-1 crosspath lock and includes upgrades in 75% sell refund', () => {
    const sim = new SimulationLoop(100);
    const board = sim.getState().boards[0]!;
    board.cash = 2000;

    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'CINDER_SPIRE', gx: 4, gy: 2 });
    sim.flushCommands();
    const tower = board.towers[0]!;
    expect(tower.totalInvested).toBe(130);

    // Upgrade A1 (110) and B1 (100)
    sim.enqueueCommand({ type: 'UPGRADE_TOWER', towerId: tower.id, path: 'A' });
    sim.enqueueCommand({ type: 'UPGRADE_TOWER', towerId: tower.id, path: 'B' });
    sim.flushCommands();
    expect(tower.pathA).toBe(1);
    expect(tower.pathB).toBe(1);

    // Upgrade A2 (240) -> 2-1 allowed
    expect(canUpgradeTower(board, tower.id, 'A')).toBe(true);
    sim.enqueueCommand({ type: 'UPGRADE_TOWER', towerId: tower.id, path: 'A' });
    const ev = sim.flushCommands();
    expect(ev.some((e) => e.type === 'TOWER_UPGRADED')).toBe(true);
    expect(tower.pathA).toBe(2);

    // Path B2 (2-2) MUST be blocked!
    expect(canUpgradeTower(board, tower.id, 'B')).toBe(false);
    sim.enqueueCommand({ type: 'UPGRADE_TOWER', towerId: tower.id, path: 'B' });
    const blockedEv = sim.flushCommands();
    expect(blockedEv.some((e) => e.type === 'TOWER_UPGRADED')).toBe(false);
    expect(tower.pathB).toBe(1);

    // Total invested = 130 + 110 + 100 + 240 = 580 -> 75% refund = 435
    expect(tower.totalInvested).toBe(580);
    expect(getSellRefund(tower)).toBe(435);
    const cashBeforeSell = board.cash;
    sim.enqueueCommand({ type: 'SELL_TOWER', towerId: tower.id });
    sim.flushCommands();
    expect(board.cash).toBe(cashBeforeSell + 435);
  });

  it('Cinder Spire A1 shreds 30% armor and A2 spawns SLAG_FIRE GroundZone on every 3rd shot', () => {
    const sim = new SimulationLoop(101);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';
    board.currentWave = 1;
    board.waveTimerTicks = 1440;
    board.cash = 2000;

    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'CINDER_SPIRE', gx: 4, gy: 2 });
    sim.flushCommands();
    const cinder = board.towers[0]!;
    sim.enqueueCommand({ type: 'UPGRADE_TOWER', towerId: cinder.id, path: 'A' });
    sim.enqueueCommand({ type: 'UPGRADE_TOWER', towerId: cinder.id, path: 'A' });
    sim.flushCommands();

    const { enemy: husk } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'GILDED_HUSK', 10, 1, 4.0);
    husk.baseSpeed = 0; // armor 0.25

    // Shot 1 lands -> sets armorShredAmount = 0.30 (4.0s)
    for (let i = 0; i < 20; i += 1) sim.stepTick();
    expect(husk.armorShredAmount).toBeCloseTo(0.3, 5);
    expect(husk.armorShredRemainingSec).toBeGreaterThan(3.0);

    // Fire 2 more times (3rd shot spawns SLAG_FIRE zone)
    cinder.cooldownTicks = 0;
    sim.stepTick();
    cinder.cooldownTicks = 0;
    for (let i = 0; i < 20; i += 1) sim.stepTick();

    const slagZones = board.zones.filter((z) => z.kind === 'SLAG_FIRE');
    expect(slagZones.length).toBeGreaterThanOrEqual(1);
    expect(slagZones[0]!.dps).toBe(25);
  });

  it('Tar Censer A2 caps at 2 TAR_POOLs, halves Shield regen, and B1 amplifies damage +20%', () => {
    const sim = new SimulationLoop(102);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';
    board.currentWave = 1;
    board.waveTimerTicks = 1440;
    board.cash = 2000;

    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'TAR_CENSER', gx: 4, gy: 2 });
    sim.flushCommands();
    const tar = board.towers[0]!;
    sim.enqueueCommand({ type: 'UPGRADE_TOWER', towerId: tar.id, path: 'A' });
    sim.enqueueCommand({ type: 'UPGRADE_TOWER', towerId: tar.id, path: 'A' });
    sim.enqueueCommand({ type: 'UPGRADE_TOWER', towerId: tar.id, path: 'B' });
    sim.flushCommands();

    const { enemy: wraith } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'AEGIS_WRAITH', 1, 1, 4.0);
    wraith.baseSpeed = 0;
    wraith.shield = 20;
    wraith.timeSinceDamaged = 3.0;

    // Shoot 3 times -> max 2 TAR_POOLs retained
    for (let s = 0; s < 3; s += 1) {
      tar.cooldownTicks = 0;
      for (let i = 0; i < 25; i += 1) sim.stepTick();
    }
    const pools = board.zones.filter((z) => z.kind === 'TAR_POOL');
    expect(pools.length).toBe(2);
    expect(wraith.drenchedDamageAmp).toBeCloseTo(0.2, 5);

    // Pause tar shooting, drain shield & wait 2.5s, then observe 1s shield regen in TAR_POOL = 7.5/s
    tar.cooldownTicks = 9999;
    wraith.shield = 0;
    wraith.timeSinceDamaged = 2.6;
    for (let i = 0; i < 60; i += 1) sim.stepTick();
    expect(wraith.inTarPool).toBe(true);
    expect(wraith.shield).toBeCloseTo(7.5, 1);
  });

  it('Shard Rail A1 pierces 4 with +15% ramp, A2 stacks focus, B1/B2 shatter & break shields', () => {
    const sim = new SimulationLoop(103);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';
    board.currentWave = 1;
    board.waveTimerTicks = 1440;
    board.cash = 3000;

    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'SHARD_RAIL', gx: 9, gy: 1 });
    sim.flushCommands();
    const rail = board.towers[0]!;
    sim.enqueueCommand({ type: 'UPGRADE_TOWER', towerId: rail.id, path: 'A' });
    sim.enqueueCommand({ type: 'UPGRADE_TOWER', towerId: rail.id, path: 'A' });
    sim.enqueueCommand({ type: 'UPGRADE_TOWER', towerId: rail.id, path: 'B' });
    sim.flushCommands();

    const { enemy: e1 } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 7.5);
    const { enemy: e2 } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 6.8);
    const { enemy: e3 } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 6.1);
    const { enemy: e4 } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 5.4);
    [e1, e2, e3, e4].forEach((e) => {
      e.baseSpeed = 0;
    });

    for (let i = 0; i < 20; i += 1) sim.stepTick();
    // Pierce 4 with +15% per hitIndex AND A2 Focus Lock stack 1 (+12% on e1):
    const focus1 = 18 * 1.12;
    expect(240 - e1.hp).toBeCloseTo(focus1, 3);
    expect(240 - e2.hp).toBeCloseTo(focus1 * 1.15, 3);
    expect(240 - e3.hp).toBeCloseTo(focus1 * 1.3, 3);
    expect(240 - e4.hp).toBeCloseTo(focus1 * 1.45, 3);
    expect(rail.focusStacks).toBe(1);

    // Separate test for B2 Aegis Breaker shield explosion
    const simB = new SimulationLoop(104);
    const boardB = simB.getState().boards[0]!;
    boardB.status = 'PLAYING';
    boardB.currentWave = 1;
    boardB.waveTimerTicks = 1440;
    boardB.cash = 3000;
    simB.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'SHARD_RAIL', gx: 4, gy: 2 });
    simB.flushCommands();
    const railB = boardB.towers[0]!;
    railB.targeting = 'CLOSE'; // target wraith at (4,1) directly above (4,2)
    simB.enqueueCommand({ type: 'UPGRADE_TOWER', towerId: railB.id, path: 'B' });
    simB.enqueueCommand({ type: 'UPGRADE_TOWER', towerId: railB.id, path: 'B' });
    simB.flushCommands();

    const { enemy: wraith } = spawnEnemyOnBoard(boardB, DEFAULT_MAP, 'AEGIS_WRAITH', 1, 1, 4.0);
    const { enemy: bystander } = spawnEnemyOnBoard(boardB, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 4.5);
    wraith.shield = 20; // 18 * 2.0 shieldMultiplier = 36 >= 20 -> breaks shield!
    wraith.baseSpeed = 0;
    bystander.baseSpeed = 0;

    for (let i = 0; i < 15; i += 1) simB.stepTick();
    expect(wraith.shield).toBe(0);
    expect(wraith.stunRemainingSec).toBeGreaterThan(0.5);
    // 40% of 75 maxShield = 30 pure AoE on bystander
    expect(240 - bystander.hp).toBeGreaterThanOrEqual(29.9);
  });

  it('Lantern Ward A1 permanently uncloaks + crit amp, B1 grants +15% aura speed, B2 shares True Sight', () => {
    const sim = new SimulationLoop(105);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';
    board.currentWave = 7;
    board.waveTimerTicks = 1440;
    board.cash = 3000;

    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'LANTERN_WARD', gx: 6, gy: 2 });
    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'SHARD_RAIL', gx: 5, gy: 2 });
    sim.flushCommands();
    const lantern = board.towers[0]!;
    const rail = board.towers[1]!;

    sim.enqueueCommand({ type: 'UPGRADE_TOWER', towerId: lantern.id, path: 'B' });
    sim.enqueueCommand({ type: 'UPGRADE_TOWER', towerId: lantern.id, path: 'B' });
    sim.enqueueCommand({ type: 'UPGRADE_TOWER', towerId: lantern.id, path: 'A' });
    sim.flushCommands();

    // B1 aura boosts adjacent SHARD_RAIL fireRate by +15%
    expect(getEffectiveFireRate(board, rail)).toBeCloseTo(1.4 * 1.15, 5);

    // Place cloaked VEIL_STALKER at (1.5, 1): > 3.2t from Lantern (6,2), <= 4.2t from Shard Rail (5,2)
    const { enemy: farStalker } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'VEIL_STALKER', 7, 1, 1.5);
    farStalker.baseSpeed = 0;

    for (let i = 0; i < 25; i += 1) sim.stepTick();
    // Shared True Sight allows SHARD_RAIL to hit farStalker
    expect(farStalker.hp).toBeLessThan(farStalker.maxHp);

    // Place cloaked VEIL_STALKER inside Lantern True Sight (6, 1) -> A1 permanently uncloaks + critAmp
    const { enemy: nearStalker } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'VEIL_STALKER', 7, 1, 6.0);
    nearStalker.baseSpeed = 0;
    sim.stepTick();
    expect(nearStalker.cloaked).toBe(false);
    expect(nearStalker.permanentlyUncloaked).toBe(true);
    expect(nearStalker.revealedCritAmp).toBeCloseTo(0.35, 5);
  });

  it('Bone Reaper A1 executes <15% HP non-boss and B2 doubles Rupture on fast/enraged enemies', () => {
    const sim = new SimulationLoop(106);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';
    board.currentWave = 1;
    board.waveTimerTicks = 1440;
    board.cash = 3000;

    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'BONE_REAPER', gx: 4, gy: 2 });
    sim.flushCommands();
    const reaper = board.towers[0]!;
    sim.enqueueCommand({ type: 'UPGRADE_TOWER', towerId: reaper.id, path: 'A' });
    sim.enqueueCommand({ type: 'UPGRADE_TOWER', towerId: reaper.id, path: 'B' });
    sim.enqueueCommand({ type: 'UPGRADE_TOWER', towerId: reaper.id, path: 'B' });
    sim.flushCommands();

    const { enemy: lowBrute } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 4.0);
    lowBrute.hp = 45; // 45 - 22 = 23 < 15% of 240 (36) -> executed!
    lowBrute.baseSpeed = 0;

    sim.stepTick();
    expect(board.enemies.some((e) => e.id === lowBrute.id)).toBe(false);

    // Enraged CINDER_BRUTE (effective speed > baseSpeed) takes 28 DPS Rupture
    const { enemy: fastBrute } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 4.0);
    fastBrute.enraged = true;
    reaper.cooldownTicks = 0;
    sim.stepTick();
    reaper.cooldownTicks = 9999;

    const hpAfterCleave = fastBrute.hp;
    for (let i = 0; i < 60; i += 1) sim.stepTick();
    expect(hpAfterCleave - fastBrute.hp).toBeCloseTo(28, 1);
  });

  it('Hex Conduit A2 scales +25% on Vexed chains and B2 reduces power cooldowns on Vexed kills', () => {
    const sim = new SimulationLoop(107);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';
    board.currentWave = 1;
    board.waveTimerTicks = 1440;
    board.cash = 3000;
    board.powerCooldowns.OVER_VEX = 300;

    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'HEX_CONDUIT', gx: 4, gy: 2 });
    sim.flushCommands();
    const hex = board.towers[0]!;
    hex.targeting = 'CLOSE'; // v1 at 4.0 is closest to (4,2) -> jump 0, v2 at 5.2 -> jump 1
    sim.enqueueCommand({ type: 'UPGRADE_TOWER', towerId: hex.id, path: 'A' });
    sim.enqueueCommand({ type: 'UPGRADE_TOWER', towerId: hex.id, path: 'A' });
    sim.enqueueCommand({ type: 'UPGRADE_TOWER', towerId: hex.id, path: 'B' });
    sim.flushCommands();

    const { enemy: v1 } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 4.0);
    const { enemy: v2 } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 5.2);
    v1.baseSpeed = 0;
    v2.baseSpeed = 0;
    v1.vexedRemainingSec = 4.0;
    v2.vexedRemainingSec = 4.0;

    sim.stepTick();
    // Jump 0: 16 * 1.30 (Vex crit) = 20.8; Jump 1 (A2): 16 * 1.25 * 1.30 = 26.0
    expect(240 - v1.hp).toBeCloseTo(16 * 1.3, 3);
    expect(240 - v2.hp).toBeCloseTo(16 * 1.25 * 1.3, 3);

    // Upgrade another HEX_CONDUIT to B2 and kill a Vexed enemy within 3.0t -> -24 ticks cooldown
    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'HEX_CONDUIT', gx: 6, gy: 2 });
    sim.flushCommands();
    const hexB = board.towers[1]!;
    sim.enqueueCommand({ type: 'UPGRADE_TOWER', towerId: hexB.id, path: 'B' });
    sim.enqueueCommand({ type: 'UPGRADE_TOWER', towerId: hexB.id, path: 'B' });
    sim.flushCommands();
    hex.cooldownTicks = 999;

    const { enemy: weakVexed } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'ASH_SKITTER', 1, 1, 6.0);
    weakVexed.vexedRemainingSec = 4.0;
    weakVexed.hp = 5;
    const cdBefore = board.powerCooldowns.OVER_VEX;
    sim.stepTick();
    expect(board.powerCooldowns.OVER_VEX).toBeLessThanOrEqual(cdBefore - 24);
  });
});
