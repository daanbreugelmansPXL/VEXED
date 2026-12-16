import { describe, expect, it } from 'vitest';
import { SimulationLoop } from '../sim/core/loop';
import { DEFAULT_MAP } from '../sim/data/maps';
import {
  TOWER_DEFINITIONS,
  TOWER_ORDER,
  type TowerTypeId,
} from '../sim/data/towers';
import { selectTarget } from '../sim/systems/combat';
import { getSellRefund } from '../sim/systems/towers';
import { spawnEnemyOnBoard } from '../sim/systems/waves';

describe('Tower definitions, placement, selling & targeting', () => {
  it('defines all 6 base towers with exact costs, ranges, fireRates, and damages', () => {
    const expectedOrder: TowerTypeId[] = [
      'CINDER_SPIRE',
      'TAR_CENSER',
      'SHARD_RAIL',
      'LANTERN_WARD',
      'BONE_REAPER',
      'HEX_CONDUIT',
    ];
    expect(TOWER_ORDER).toEqual(expectedOrder);

    expect(TOWER_DEFINITIONS.CINDER_SPIRE.cost).toBe(130);
    expect(TOWER_DEFINITIONS.CINDER_SPIRE.range).toBe(2.8);
    expect(TOWER_DEFINITIONS.CINDER_SPIRE.fireRate).toBe(0.9);
    expect(TOWER_DEFINITIONS.CINDER_SPIRE.damage).toBe(26);

    expect(TOWER_DEFINITIONS.TAR_CENSER.cost).toBe(110);
    expect(TOWER_DEFINITIONS.TAR_CENSER.range).toBe(2.4);
    expect(TOWER_DEFINITIONS.TAR_CENSER.fireRate).toBe(0.75);
    expect(TOWER_DEFINITIONS.TAR_CENSER.damage).toBe(8);

    expect(TOWER_DEFINITIONS.SHARD_RAIL.cost).toBe(140);
    expect(TOWER_DEFINITIONS.SHARD_RAIL.range).toBe(4.2);
    expect(TOWER_DEFINITIONS.SHARD_RAIL.fireRate).toBe(1.4);
    expect(TOWER_DEFINITIONS.SHARD_RAIL.damage).toBe(18);

    expect(TOWER_DEFINITIONS.LANTERN_WARD.cost).toBe(120);
    expect(TOWER_DEFINITIONS.LANTERN_WARD.range).toBe(3.2);
    expect(TOWER_DEFINITIONS.LANTERN_WARD.fireRate).toBe(2.5);
    expect(TOWER_DEFINITIONS.LANTERN_WARD.damage).toBe(7);

    expect(TOWER_DEFINITIONS.BONE_REAPER.cost).toBe(135);
    expect(TOWER_DEFINITIONS.BONE_REAPER.range).toBe(1.7);
    expect(TOWER_DEFINITIONS.BONE_REAPER.fireRate).toBe(1.1);
    expect(TOWER_DEFINITIONS.BONE_REAPER.damage).toBe(22);

    expect(TOWER_DEFINITIONS.HEX_CONDUIT.cost).toBe(155);
    expect(TOWER_DEFINITIONS.HEX_CONDUIT.range).toBe(3.0);
    expect(TOWER_DEFINITIONS.HEX_CONDUIT.fireRate).toBe(1.0);
    expect(TOWER_DEFINITIONS.HEX_CONDUIT.damage).toBe(16);
  });

  it('places towers on BUILD and CONDUIT during PREP and PLAYING, and rejects invalid/occupied/unaffordable tiles', () => {
    const sim = new SimulationLoop(1337);
    // Start Cash is 260

    // Invalid: PATH tile (1, 1)
    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'TAR_CENSER', gx: 1, gy: 1 });
    // Invalid: BLOCKED corner (0, 0)
    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'TAR_CENSER', gx: 0, gy: 0 });
    // Invalid: out of bounds
    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'TAR_CENSER', gx: -1, gy: 2 });
    let events = sim.flushCommands();
    expect(events.some((e) => e.type === 'TOWER_PLACED')).toBe(false);
    expect(sim.getState().boards[0]!.towers).toHaveLength(0);
    expect(sim.getState().boards[0]!.cash).toBe(260);

    // Valid: CONDUIT tile (5, 2) during PREP with CINDER_SPIRE (130)
    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'CINDER_SPIRE', gx: 5, gy: 2 });
    events = sim.flushCommands();
    expect(events.some((e) => e.type === 'TOWER_PLACED')).toBe(true);

    const board = sim.getState().boards[0]!;
    expect(board.cash).toBe(130);
    expect(board.towers).toHaveLength(1);
    expect(board.towers[0]!.onConduit).toBe(true);
    expect(board.towers[0]!.totalInvested).toBe(130);
    expect(board.towers[0]!.targeting).toBe('FIRST');

    // Start PLAYING
    sim.enqueueCommand({ type: 'CALL_WAVE_EARLY' });
    sim.flushCommands();

    // Invalid: already occupied (5, 2)
    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'TAR_CENSER', gx: 5, gy: 2 });
    // Invalid: too expensive (HEX_CONDUIT = 155 > 130 cash)
    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'HEX_CONDUIT', gx: 2, gy: 2 });
    events = sim.flushCommands();
    expect(events.some((e) => e.type === 'TOWER_PLACED')).toBe(false);

    // Valid: BUILD tile (2, 2) during PLAYING with LANTERN_WARD (120)
    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'LANTERN_WARD', gx: 2, gy: 2 });
    events = sim.flushCommands();
    expect(events.some((e) => e.type === 'TOWER_PLACED')).toBe(true);
    expect(board.towers).toHaveLength(2);
    expect(board.towers[1]!.onConduit).toBe(false);
    expect(board.cash).toBe(10);
  });

  it('sells towers for exact 75% refund, frees tile, and updates targeting mode', () => {
    const sim = new SimulationLoop(42);
    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'HEX_CONDUIT', gx: 6, gy: 4 });
    sim.flushCommands();

    const board = sim.getState().boards[0]!;
    const tower = board.towers[0]!;
    expect(board.cash).toBe(105); // 260 - 155
    expect(getSellRefund(tower)).toBe(Math.round(155 * 0.75)); // 116

    sim.enqueueCommand({
      type: 'SET_TARGETING',
      towerId: tower.id,
      targeting: 'STRONG',
    });
    let events = sim.flushCommands();
    expect(tower.targeting).toBe('STRONG');
    expect(events.some((e) => e.type === 'TOWER_TARGETING_CHANGED')).toBe(true);

    sim.enqueueCommand({ type: 'SELL_TOWER', towerId: tower.id });
    events = sim.flushCommands();
    expect(events.some((e) => e.type === 'TOWER_SOLD')).toBe(true);
    expect(board.towers).toHaveLength(0);
    expect(board.cash).toBe(105 + 116); // 221

    // Tile (6, 4) can now be built on again
    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'TAR_CENSER', gx: 6, gy: 4 });
    sim.flushCommands();
    expect(board.towers).toHaveLength(1);
  });

  it('selects exact target for FIRST, LAST, STRONG, and CLOSE modes', () => {
    const sim = new SimulationLoop(77);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';
    board.cash = 1000;

    // Place tower at (4, 2) with range 3.5
    sim.enqueueCommand({ type: 'PLACE_TOWER', towerType: 'SHARD_RAIL', gx: 4, gy: 2 });
    sim.flushCommands();
    const tower = board.towers[0]!;

    // Spawn 4 enemies at different path distances along (0..8, 1) and (8, 1..3)
    const { enemy: eLast } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'ASH_SKITTER', 1, 1, 2.0); // (2, 1), dist from (4,2) = sqrt(5) ~ 2.24
    const { enemy: eClose } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'ASH_SKITTER', 1, 1, 4.0); // (4, 1), dist from (4,2) = 1.0
    const { enemy: eStrong } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1, 5.5); // (5.5, 1), 240 HP
    const { enemy: eFirst } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'ASH_SKITTER', 1, 1, 7.0); // (7, 1), highest distanceTraveled

    tower.targeting = 'FIRST';
    expect(selectTarget(board.enemies, tower, 4.2)?.id).toBe(eFirst.id);

    tower.targeting = 'LAST';
    expect(selectTarget(board.enemies, tower, 4.2)?.id).toBe(eLast.id);

    tower.targeting = 'STRONG';
    expect(selectTarget(board.enemies, tower, 4.2)?.id).toBe(eStrong.id);

    tower.targeting = 'CLOSE';
    expect(selectTarget(board.enemies, tower, 4.2)?.id).toBe(eClose.id);
  });
});
