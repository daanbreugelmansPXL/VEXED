import { describe, expect, it } from 'vitest';
import { DT, SimulationLoop } from '../sim/core/loop';
import type { HexContractId } from '../sim/data/contracts';
import type { TowerTypeId } from '../sim/data/towers';
import type { UpgradePath } from '../sim/data/upgrades';
import { canPlaceTower } from '../sim/systems/towers';
import { getMapById } from '../sim/data/maps';
import { canTriggerTithe } from '../sim/systems/economy';
import { canActivatePower } from '../sim/systems/powers';
import { canEvolveTower, canUpgradeTower } from '../sim/systems/upgrades';

interface BuildStep {
  towerType: TowerTypeId;
  gx: number;
  gy: number;
  priority: number;
}

const STRATEGIC_BUILD_PLAN: BuildStep[] = [
  { towerType: 'CINDER_SPIRE', gx: 5, gy: 2, priority: 1 }, // Conduit + hits y=1 & y=3
  { towerType: 'TAR_CENSER', gx: 4, gy: 2, priority: 2 },   // IGNITE_OIL with (5,2)
  { towerType: 'LANTERN_WARD', gx: 6, gy: 2, priority: 3 }, // True Sight + aura
  { towerType: 'SHARD_RAIL', gx: 7, gy: 2, priority: 4 },   // PRISM_SHATTER with (6,2)
  { towerType: 'HEX_CONDUIT', gx: 5, gy: 4, priority: 5 },  // Central chain + mark
  { towerType: 'BONE_REAPER', gx: 6, gy: 4, priority: 6 },  // Conduit + CURSED_HARVEST
  { towerType: 'TAR_CENSER', gx: 4, gy: 4, priority: 7 },   // VOLATILE_MIRE with (5,4)
  { towerType: 'SHARD_RAIL', gx: 7, gy: 4, priority: 8 },   // Heavy single-target / boss DPS
  { towerType: 'CINDER_SPIRE', gx: 2, gy: 4, priority: 9 }, // Bend coverage
  { towerType: 'SHARD_RAIL', gx: 7, gy: 6, priority: 10 },  // Lower lane pierce/boss
  { towerType: 'CINDER_SPIRE', gx: 5, gy: 6, priority: 11 },
  { towerType: 'TAR_CENSER', gx: 4, gy: 6, priority: 12 },  // Second IGNITE_OIL on lower lane
];

const UPGRADE_PREFS: Record<TowerTypeId, UpgradePath[]> = {
  SHARD_RAIL: ['A', 'A', 'B'],
  CINDER_SPIRE: ['A', 'A', 'B'],
  TAR_CENSER: ['B', 'A', 'B'],
  LANTERN_WARD: ['B', 'B', 'A'],
  BONE_REAPER: ['A', 'A', 'B'],
  HEX_CONDUIT: ['A', 'A', 'B'],
};

const CONTRACT_PREFERENCE: HexContractId[] = [
  'FRACTURED_GREED',
  'BLOOD_HASTE',
  'IRON_TITHE',
  'VEIL_OF_ASH',
];

function runStrategicMatch(seed: number) {
  const sim = new SimulationLoop(seed, 1);
  const map = getMapById(sim.getState().boards[0]!.mapId);
  const maxTicks = 50000;

  // Call wave 1 immediately after initial setup check or let prep run a moment
  for (let step = 0; step < maxTicks; step += 1) {
    const state = sim.getState();
    const board = state.boards[0]!;

    if (board.status === 'VICTORY' || board.status === 'DEFEAT') {
      break;
    }

    // Periodic strategic decisions every 15 ticks (0.25s)
    if (step % 15 === 0) {
      // 1. Accept safe-ish Hex Contracts on early/mid waves (at least W2 & W4/W6)
      if (
        board.offeredContracts.length > 0 &&
        board.activeContract === null &&
        board.currentWave <= 10 &&
        board.towers.length >= 2 &&
        board.hp >= 12
      ) {
        const chosen =
          CONTRACT_PREFERENCE.find((id) => board.offeredContracts.includes(id)) ??
          board.offeredContracts[0];
        if (chosen) {
          sim.enqueueCommand({ type: 'ACCEPT_CONTRACT', contractId: chosen });
        }
      }

      // 2. Eco scaling via Soul Tithe in waves 1..10 once we have an opening defense
      if (
        board.currentWave >= 1 &&
        board.currentWave <= 11 &&
        board.towers.length >= 2 &&
        canTriggerTithe(board) &&
        (board.eco < 148 || (board.cash >= 220 && board.eco < 220))
      ) {
        sim.enqueueCommand({ type: 'TRIGGER_TITHE' });
      }

      // 3. Place core towers in priority order
      for (const plan of STRATEGIC_BUILD_PLAN) {
        const exists = board.towers.some(
          (t) => t.gx === plan.gx && t.gy === plan.gy,
        );
        if (exists) continue;
        if (canPlaceTower(board, map, plan.towerType, plan.gx, plan.gy)) {
          sim.enqueueCommand({
            type: 'PLACE_TOWER',
            towerType: plan.towerType,
            gx: plan.gx,
            gy: plan.gy,
          });
          // Boss/tank priority on Shard Rail
          break;
        }
        // Only hold cash for top 6 core towers before moving to upgrades
        if (plan.priority <= 6) break;
      }

      // 4. Evolve any ready tower
      for (const tower of board.towers) {
        if (canEvolveTower(board, tower.id)) {
          sim.enqueueCommand({ type: 'EVOLVE_TOWER', towerId: tower.id });
          break;
        }
      }

      // 5. Upgrade core towers cleanly along 2-1 paths once core 6 are placed
      if (board.towers.length >= 4 && board.currentWave >= 3) {
        let upgraded = false;
        // Prioritize SHARD_RAIL & CINDER_SPIRE & LANTERN_WARD upgrades
        const sortedTowers = [...board.towers].sort((a, b) => {
          const score = (t: typeof a) =>
            t.type === 'SHARD_RAIL'
              ? 3
              : t.type === 'CINDER_SPIRE'
                ? 2
                : t.type === 'LANTERN_WARD'
                  ? 2
                  : 1;
          return score(b) - score(a);
        });

        for (const tower of sortedTowers) {
          if (upgraded) break;
          const prefs = UPGRADE_PREFS[tower.type];
          for (const path of prefs) {
            if (canUpgradeTower(board, tower.id, path)) {
              sim.enqueueCommand({
                type: 'UPGRADE_TOWER',
                towerId: tower.id,
                path,
              });
              if (tower.type === 'SHARD_RAIL' && tower.targeting !== 'STRONG') {
                sim.enqueueCommand({
                  type: 'SET_TARGETING',
                  towerId: tower.id,
                  targeting: 'STRONG',
                });
              }
              upgraded = true;
              break;
            }
          }
        }
      }

      // 6. Tactical Vex Powers when enemies are active
      if (board.status === 'PLAYING' && board.enemies.length > 0) {
        const boss = board.enemies.find((e) => e.isBoss);
        const frontEnemy = [...board.enemies].sort(
          (a, b) => b.distanceTraveled - a.distanceTraveled,
        )[0];

        if (canActivatePower(board, 'RIFT_SHACKLE') && (boss || frontEnemy)) {
          const anchor = boss ?? frontEnemy!;
          sim.enqueueCommand({
            type: 'ACTIVATE_POWER',
            power: 'RIFT_SHACKLE',
            x: anchor.x,
            y: anchor.y,
          });
        }

        const vexedCount = board.enemies.filter(
          (e) => e.hp > 0 && e.vexedRemainingSec > 0,
        ).length;
        if (
          canActivatePower(board, 'CATACLYSM') &&
          (boss !== undefined || vexedCount >= 4)
        ) {
          sim.enqueueCommand({ type: 'ACTIVATE_POWER', power: 'CATACLYSM' });
        }

        if (canActivatePower(board, 'OVER_VEX')) {
          const dpsTower =
            board.towers.find(
              (t) =>
                t.type === 'SHARD_RAIL' &&
                t.overVexTicks === 0 &&
                t.overheatTicks === 0 &&
                t.disabledTicks === 0,
            ) ??
            board.towers.find(
              (t) =>
                t.type === 'CINDER_SPIRE' &&
                t.overVexTicks === 0 &&
                t.overheatTicks === 0 &&
                t.disabledTicks === 0,
            );
          if (dpsTower && (boss || board.enemies.length >= 6)) {
            sim.enqueueCommand({
              type: 'ACTIVATE_POWER',
              power: 'OVER_VEX',
              towerId: dpsTower.id,
            });
          }
        }
      }
    }

    sim.advance(DT);
  }

  return sim.getState();
}

describe('W1-W15 balance and full-run determinism', () => {
  it('allows a strategic Conduit + Chemistry + Eco + 2-1 upgrade build to defeat W1-W15 including Vexed Warden', () => {
    const finalState = runStrategicMatch(20261216);
    const board = finalState.boards[0]!;

    expect(board.status).toBe('VICTORY');
    expect(board.currentWave).toBe(15);
    expect(board.hp).toBeGreaterThan(0);

    expect(board.stats.totalKills).toBeGreaterThan(100);
    expect(board.stats.vexedKills).toBeGreaterThan(0);
    expect(board.stats.chemistryProcs).toBeGreaterThan(0);
    expect(board.stats.maxEcoReached).toBeGreaterThan(100);
    expect(board.stats.contractsCompleted).toBeGreaterThanOrEqual(1);
    expect(board.stats.powersUsed).toBeGreaterThanOrEqual(1);
    expect(board.stats.totalDamageDealt).toBeGreaterThan(0);
    expect(board.stats.runDurationTicks).toBeGreaterThan(0);
  });

  it('defeats a minimal passive 2-tower build before Wave 10', () => {
    const sim = new SimulationLoop(20261216, 1);
    sim.enqueueCommand({
      type: 'PLACE_TOWER',
      towerType: 'CINDER_SPIRE',
      gx: 5,
      gy: 2,
    });
    sim.enqueueCommand({
      type: 'PLACE_TOWER',
      towerType: 'TAR_CENSER',
      gx: 4,
      gy: 2,
    });

    for (let step = 0; step < 30000; step += 1) {
      sim.advance(DT);
      const board = sim.getState().boards[0]!;
      if (board.status === 'DEFEAT' || board.status === 'VICTORY') {
        break;
      }
    }

    const board = sim.getState().boards[0]!;
    expect(board.status).toBe('DEFEAT');
    expect(board.currentWave).toBeLessThan(10);
  });

  it('produces bit-for-bit identical results across two full W1-W15 runs with the same seed', () => {
    const runA = runStrategicMatch(20261216);
    const runB = runStrategicMatch(20261216);

    const bA = runA.boards[0]!;
    const bB = runB.boards[0]!;

    expect(runA.tick).toBe(runB.tick);
    expect(bA.status).toBe(bB.status);
    expect(bA.cash).toBe(bB.cash);
    expect(bA.eco).toBe(bB.eco);
    expect(bA.vex).toBe(bB.vex);
    expect(bA.hp).toBe(bB.hp);
    expect(bA.stats).toEqual(bB.stats);
  });
});
