import { describe, expect, it } from 'vitest';
import { SimulationLoop } from '../sim/core/loop';
import { DEFAULT_MAP } from '../sim/data/maps';
import { getEffectiveSpeed } from '../sim/systems/pathing';
import { spawnEnemyOnBoard } from '../sim/systems/waves';

describe('Hex Contracts (Even Waves, 4 Risks & Full/Partial/Broken Payouts)', () => {
  it('deterministically offers 2 unique contracts on even waves and clears unaccepted offers on odd waves', () => {
    const simA = new SimulationLoop(777);
    const simB = new SimulationLoop(777);

    // Start Wave 1 (odd) -> no offer
    simA.enqueueCommand({ type: 'CALL_WAVE_EARLY' });
    simB.enqueueCommand({ type: 'CALL_WAVE_EARLY' });
    simA.flushCommands();
    simB.flushCommands();
    expect(simA.getState().boards[0]!.offeredContracts).toHaveLength(0);

    // Drain Wave 1 spawns & early call Wave 2 (even)
    for (let i = 0; i < 450; i += 1) {
      simA.stepTick();
      simB.stepTick();
    }
    simA.enqueueCommand({ type: 'CALL_WAVE_EARLY' });
    simB.enqueueCommand({ type: 'CALL_WAVE_EARLY' });
    const evA = simA.flushCommands();
    simB.flushCommands();

    expect(evA.some((e) => e.type === 'CONTRACTS_OFFERED')).toBe(true);
    const offersA = simA.getState().boards[0]!.offeredContracts;
    const offersB = simB.getState().boards[0]!.offeredContracts;
    expect(offersA).toHaveLength(2);
    expect(offersA[0]).not.toBe(offersA[1]);
    expect(offersA).toEqual(offersB);

    // Drain Wave 2 spawns & start Wave 3 (odd) without accepting -> offers clear
    for (let i = 0; i < 600; i += 1) simA.stepTick();
    simA.enqueueCommand({ type: 'CALL_WAVE_EARLY' });
    simA.flushCommands();
    expect(simA.getState().boards[0]!.offeredContracts).toHaveLength(0);
  });

  it('applies BLOOD_HASTE, IRON_TITHE, VEIL_OF_ASH, and FRACTURED_GREED effects accurately', () => {
    // BLOOD_HASTE (+25% speed) & FULL payout (0 leaks -> 100% + 15 Vex)
    const sim1 = new SimulationLoop(301);
    const b1 = sim1.getState().boards[0]!;
    b1.status = 'PLAYING';
    b1.currentWave = 2;
    b1.offeredContracts = ['BLOOD_HASTE', 'IRON_TITHE'];
    sim1.enqueueCommand({ type: 'ACCEPT_CONTRACT', contractId: 'BLOOD_HASTE' });
    sim1.flushCommands();

    const { enemy: e1 } = spawnEnemyOnBoard(b1, DEFAULT_MAP, 'ASH_SKITTER', 2, 1, 0);
    expect(getEffectiveSpeed(e1, 1.25)).toBeCloseTo(1.95 * 1.25, 4);
    e1.baseSpeed = 0; // keep on board without leaking so FULL payout triggers at 1500 ticks
    b1.waveTimerTicks = 99999;
    b1.ecoTimerTicks = 99999;
    const ecoBefore = b1.eco;
    const cashBefore = b1.cash;
    const vexBefore = b1.vex;
    let resolvedEv: { ecoGain: number; cashGain: number; vexGain: number } | null = null;
    for (let i = 0; i < 1500; i += 1) {
      const ev = sim1.stepTick();
      const found = ev.find(
        (e) => e.type === 'CONTRACT_RESOLVED' && e.outcome === 'FULL',
      );
      if (found && found.type === 'CONTRACT_RESOLVED') {
        resolvedEv = found;
      }
    }
    expect(resolvedEv).not.toBeNull();
    expect(resolvedEv!.ecoGain).toBe(25);
    expect(resolvedEv!.cashGain).toBe(80);
    expect(resolvedEv!.vexGain).toBe(15);
    expect(b1.eco).toBe(ecoBefore + 25);
    expect(b1.cash).toBe(cashBefore + 80);
    expect(b1.vex).toBeCloseTo(Math.min(100, vexBefore + 15 + 25), 4); // +15 contract +25 passive Vex

    // IRON_TITHE spawns 4 IRON_HUSK on W2 and 6 IRON_HUSK on W8
    const sim2 = new SimulationLoop(302);
    const b2 = sim2.getState().boards[0]!;
    b2.status = 'PLAYING';
    b2.currentWave = 8;
    b2.offeredContracts = ['IRON_TITHE', 'VEIL_OF_ASH'];
    sim2.enqueueCommand({ type: 'ACCEPT_CONTRACT', contractId: 'IRON_TITHE' });
    sim2.flushCommands();
    for (let i = 0; i < 200; i += 1) sim2.stepTick();
    expect(b2.enemies.filter((e) => e.type === 'IRON_HUSK')).toHaveLength(6);

    // VEIL_OF_ASH gives +30% Max HP extra Shield to current and newly spawned enemies
    const sim3 = new SimulationLoop(303);
    const b3 = sim3.getState().boards[0]!;
    b3.status = 'PLAYING';
    b3.currentWave = 2;
    b3.offeredContracts = ['VEIL_OF_ASH', 'FRACTURED_GREED'];
    const { enemy: existing } = spawnEnemyOnBoard(b3, DEFAULT_MAP, 'CINDER_BRUTE', 2, 1, 2.0);
    sim3.enqueueCommand({ type: 'ACCEPT_CONTRACT', contractId: 'VEIL_OF_ASH' });
    sim3.flushCommands();
    const expectedBonus = Math.round(existing.maxHp * 0.3);
    expect(existing.shield).toBe(expectedBonus);
    const { enemy: spawnedAfter } = spawnEnemyOnBoard(b3, DEFAULT_MAP, 'CINDER_BRUTE', 2, 2, 1.0);
    expect(spawnedAfter.shield).toBe(Math.round(spawnedAfter.maxHp * 0.3));

    // FRACTURED_GREED: -15% tower damage, +8 Cash on Vexed kill
    const sim4 = new SimulationLoop(304);
    const b4 = sim4.getState().boards[0]!;
    b4.status = 'PLAYING';
    b4.currentWave = 2;
    b4.cash = 1000;
    b4.offeredContracts = ['FRACTURED_GREED', 'BLOOD_HASTE'];
    sim4.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'LANTERN_WARD', gx: 4, gy: 2 });
    sim4.enqueueCommand({ type: 'ACCEPT_CONTRACT', contractId: 'FRACTURED_GREED' });
    sim4.flushCommands();

    const { enemy: weakVex } = spawnEnemyOnBoard(b4, DEFAULT_MAP, 'ASH_SKITTER', 2, 1, 4.0);
    weakVex.vexedRemainingSec = 4.0;
    weakVex.hp = 8; // 7 * 0.85 * 1.30 = 7.735 < 8 -> survives 1st shot, dies on 2nd
    weakVex.baseSpeed = 0;
    const cashPreKill = b4.cash;
    sim4.stepTick();
    expect(weakVex.hp).toBeCloseTo(8 - 7 * 0.85 * 1.3, 3);
    for (let i = 0; i < 30; i += 1) sim4.stepTick();
    // Killed: bounty (4) + FRACTURED_GREED bonus (+8) = +12 Cash
    expect(b4.cash).toBe(cashPreKill + weakVex.bounty + 8);
  });

  it('pays PARTIAL (50%) on 1-2 leaks and BREAKS immediately (0 reward) at >= 3 leaks', () => {
    // PARTIAL: 1 leak -> 50% rounded reward, 0 Vex
    const simP = new SimulationLoop(401);
    const bP = simP.getState().boards[0]!;
    bP.status = 'PLAYING';
    bP.currentWave = 2;
    bP.waveTimerTicks = 99999;
    bP.ecoTimerTicks = 99999;
    bP.vex = 10;
    bP.offeredContracts = ['BLOOD_HASTE', 'IRON_TITHE']; // BLOOD_HASTE: 25 Eco, 80 Cash -> 50% = 13 Eco, 40 Cash
    simP.enqueueCommand({ type: 'ACCEPT_CONTRACT', contractId: 'BLOOD_HASTE' });
    simP.flushCommands();

    // Keep stationary enemy so Wave 3 doesn't spawn & leak during the 1500-tick window
    const { enemy: anchorP } = spawnEnemyOnBoard(bP, DEFAULT_MAP, 'GILDED_HUSK', 10, 1, 0);
    anchorP.baseSpeed = 0;

    // Leak 1 ASH_SKITTER (leakDamage = 1)
    spawnEnemyOnBoard(bP, DEFAULT_MAP, 'ASH_SKITTER', 2, 1, DEFAULT_MAP.totalPathLength - 0.01);
    let partialEv: { vexGain: number } | null = null;
    for (let i = 0; i < 1500; i += 1) {
      const ev = simP.stepTick();
      const found = ev.find(
        (e) => e.type === 'CONTRACT_RESOLVED' && e.outcome === 'PARTIAL',
      );
      if (found && found.type === 'CONTRACT_RESOLVED') {
        partialEv = found;
      }
    }
    expect(partialEv).not.toBeNull();
    expect(partialEv!.vexGain).toBe(0);
    expect(bP.eco).toBe(40 + Math.round(25 * 0.5)); // 53
    expect(bP.cash).toBe(260 + Math.round(80 * 0.5)); // 300
    expect(bP.vex).toBeCloseTo(10 + 25, 4); // only +25 passive Vex, 0 contract Vex bonus

    // BROKEN: >= 3 leaks cancels immediately with 0 reward
    const simB = new SimulationLoop(402);
    const bB = simB.getState().boards[0]!;
    bB.status = 'PLAYING';
    bB.currentWave = 2;
    bB.offeredContracts = ['BLOOD_HASTE', 'FRACTURED_GREED'];
    simB.enqueueCommand({ type: 'ACCEPT_CONTRACT', contractId: 'BLOOD_HASTE' });
    simB.flushCommands();

    // Leak 1 GILDED_HUSK (leakDamage = 5 >= 3)
    spawnEnemyOnBoard(bB, DEFAULT_MAP, 'GILDED_HUSK', 10, 1, DEFAULT_MAP.totalPathLength - 0.005);
    const events = simB.stepTick();
    expect(
      events.some((e) => e.type === 'CONTRACT_RESOLVED' && e.outcome === 'BROKEN'),
    ).toBe(true);
    expect(bB.activeContract).toBeNull();
    expect(bB.eco).toBe(40);
    expect(bB.cash).toBe(260);
  });
});
