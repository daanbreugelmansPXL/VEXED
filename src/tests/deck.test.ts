import { describe, expect, it } from 'vitest';
import { SimulationLoop } from '../sim/core/loop';
import { getMapById } from '../sim/data/maps';
import { computeRunSoulsEarned } from '../sim/systems/economy';
import { canPlaceTower } from '../sim/systems/towers';

describe('Deck enforcement, Contracts toggle, and Souls rewards', () => {
  it('enforces allowedTowers during placement when provided', () => {
    const sim = new SimulationLoop(42, 1, {
      allowedTowers: ['CINDER_SPIRE', 'TAR_CENSER'],
    });
    const map = getMapById(sim.getState().boards[0]!.mapId);

    // Allowed tower places successfully
    expect(canPlaceTower(sim.getState().boards[0]!, map, 'CINDER_SPIRE', 5, 2)).toBe(true);
    sim.enqueueCommand({
      type: 'PLACE_TOWER',
      towerType: 'CINDER_SPIRE',
      gx: 5,
      gy: 2,
    });
    const okEvents = sim.flushCommands();
    expect(okEvents.some((e) => e.type === 'TOWER_PLACED')).toBe(true);
    expect(sim.getState().boards[0]!.towers).toHaveLength(1);

    // Disallowed tower outside deck is rejected
    expect(canPlaceTower(sim.getState().boards[0]!, map, 'SHARD_RAIL', 6, 2)).toBe(false);
    const cashBefore = sim.getState().boards[0]!.cash;
    sim.enqueueCommand({
      type: 'PLACE_TOWER',
      towerType: 'SHARD_RAIL',
      gx: 6,
      gy: 2,
    });
    const badEvents = sim.flushCommands();
    expect(badEvents).toHaveLength(0);
    expect(sim.getState().boards[0]!.cash).toBe(cashBefore);
    expect(sim.getState().boards[0]!.towers).toHaveLength(1);
  });

  it('suppresses Hex Contract offers when enableContracts is false while preserving default behavior', () => {
    const disabledSim = new SimulationLoop(99, 1, { enableContracts: false });
    // Start Wave 1 then advance until Wave 2 begins
    disabledSim.enqueueCommand({ type: 'CALL_WAVE_EARLY' });
    disabledSim.flushCommands();

    for (let i = 0; i < 2000; i += 1) {
      disabledSim.advance(1 / 60);
      if (disabledSim.getState().boards[0]!.currentWave >= 2) break;
    }

    expect(disabledSim.getState().boards[0]!.currentWave).toBe(2);
    expect(disabledSim.getState().boards[0]!.offeredContracts).toHaveLength(0);

    // Default loop still offers 2 contracts on Wave 2
    const defaultSim = new SimulationLoop(99, 1);
    defaultSim.enqueueCommand({ type: 'CALL_WAVE_EARLY' });
    defaultSim.flushCommands();
    for (let i = 0; i < 2000; i += 1) {
      defaultSim.advance(1 / 60);
      if (defaultSim.getState().boards[0]!.currentWave >= 2) break;
    }
    expect(defaultSim.getState().boards[0]!.currentWave).toBe(2);
    expect(defaultSim.getState().boards[0]!.offeredContracts).toHaveLength(2);
  });

  it('computes run Souls earned accurately from wave, victory bonus, and vexed kills', () => {
    const baseStats = {
      totalKills: 50,
      vexedKills: 10,
      maxEcoReached: 80,
      chemistryProcs: 4,
      contractsCompleted: 0,
      contractsFullCleared: 0,
      evolutionsUnlocked: 0,
      powersUsed: 1,
      totalDamageDealt: 1000,
      runDurationTicks: 3600,
    };

    expect(
      computeRunSoulsEarned({
        currentWave: 6,
        status: 'DEFEAT',
        stats: baseStats,
      }),
    ).toBe(95); // 6*15 + 0 + 10*0.5

    expect(
      computeRunSoulsEarned({
        currentWave: 15,
        status: 'VICTORY',
        stats: { ...baseStats, vexedKills: 40 },
      }),
    ).toBe(365); // 15*15 + 120 + 40*0.5
  });
});
