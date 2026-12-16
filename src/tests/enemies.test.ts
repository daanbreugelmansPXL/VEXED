import { describe, expect, it } from 'vitest';
import { SimulationLoop } from '../sim/core/loop';
import {
  ENEMY_DEFINITIONS,
  type EnemyTypeId,
  waveBountyScale,
  waveHpScale,
} from '../sim/data/enemies';
import { DEFAULT_MAP } from '../sim/data/maps';
import { MAX_WAVES, WAVES, getWaveDefinition } from '../sim/data/waves';
import { applyEnemyDamage } from '../sim/systems/damage';
import { getEffectiveSpeed } from '../sim/systems/pathing';
import { spawnEnemyOnBoard } from '../sim/systems/waves';

describe('Enemy definitions, 15 waves & damage pipeline', () => {
  it('computes exact wave HP and bounty scaling formulas', () => {
    expect(waveHpScale(1)).toBeCloseTo(1, 6);
    expect(waveHpScale(5)).toBeCloseTo(1 + 0.16 * 4 + 0.018 * 16, 6);
    expect(waveHpScale(15)).toBeCloseTo(1 + 0.16 * 14 + 0.018 * 196, 6);

    expect(waveBountyScale(1)).toBe(1.0);
    expect(waveBountyScale(9)).toBe(1.0);
    expect(waveBountyScale(10)).toBe(0.8);
    expect(waveBountyScale(12)).toBe(0.8);
    expect(waveBountyScale(13)).toBe(0.6);
    expect(waveBountyScale(15)).toBe(0.6);
  });

  it('defines all 8 enemy types and all 15 waves with valid compositions', () => {
    const expectedTypes: EnemyTypeId[] = [
      'ASH_SKITTER',
      'IRON_HUSK',
      'AEGIS_WRAITH',
      'VEIL_STALKER',
      'CINDER_BRUTE',
      'TITHE_WISP',
      'GILDED_HUSK',
      'VEXED_WARDEN',
    ];
    for (const type of expectedTypes) {
      expect(ENEMY_DEFINITIONS[type]).toBeDefined();
    }

    expect(MAX_WAVES).toBe(15);
    expect(WAVES).toHaveLength(15);
    expect(getWaveDefinition(7)?.previewTags).toContain('CLOAK');
    expect(getWaveDefinition(10)?.previewTags).toContain('MINI-BOSS');
    expect(getWaveDefinition(15)?.previewTags).toContain('BOSS');
  });

  it('applies 50% armor reduction on IRON_HUSK unless pure damage is used', () => {
    const sim = new SimulationLoop(1);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';

    const { enemy } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'IRON_HUSK', 1, 1);
    expect(enemy.maxHp).toBe(110);
    expect(enemy.armor).toBe(0.5);

    applyEnemyDamage(board, enemy, 40, { tick: 2 }, DEFAULT_MAP);
    expect(enemy.hp).toBeCloseTo(90, 5); // 40 * (1 - 0.5) = 20

    applyEnemyDamage(board, enemy, 40, { pure: true, tick: 3 }, DEFAULT_MAP);
    expect(enemy.hp).toBeCloseTo(50, 5); // pure ignores armor
  });

  it('absorbs damage in AEGIS_WRAITH shield first and regens at 15/s after 2.5s delay', () => {
    const sim = new SimulationLoop(2);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';
    board.currentWave = 1;
    board.waveTimerTicks = 1440;

    const { enemy } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'AEGIS_WRAITH', 1, 1);
    expect(enemy.shield).toBe(75);
    expect(enemy.hp).toBe(75);

    // 95 damage -> drains 75 shield, overflows 20 into HP
    applyEnemyDamage(board, enemy, 95, { tick: 1 }, DEFAULT_MAP);
    expect(enemy.shield).toBe(0);
    expect(enemy.hp).toBe(55);
    expect(enemy.timeSinceDamaged).toBe(0);

    // Step 149 ticks (< 2.5s): no regen yet
    for (let i = 0; i < 149; i += 1) {
      sim.stepTick();
    }
    expect(enemy.shield).toBe(0);

    // Step 61 more ticks (past 2.5s -> ~1.0s of regen at 15/s)
    for (let i = 0; i < 61; i += 1) {
      sim.stepTick();
    }
    expect(enemy.shield).toBeGreaterThan(14.5);
    expect(enemy.shield).toBeLessThanOrEqual(15.5);
  });

  it('enrages CINDER_BRUTE permanently under 40% HP (+40% movespeed)', () => {
    const sim = new SimulationLoop(3);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';

    const { enemy } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'CINDER_BRUTE', 1, 1);
    expect(enemy.enraged).toBe(false);
    expect(getEffectiveSpeed(enemy)).toBeCloseTo(0.85, 5);

    // Deal 145 damage out of 240 HP -> 95/240 = 39.58% < 40%
    const events = applyEnemyDamage(board, enemy, 145, { tick: 5 }, DEFAULT_MAP);
    expect(events.some((e) => e.type === 'ENEMY_ENRAGED')).toBe(true);
    expect(enemy.enraged).toBe(true);
    expect(getEffectiveSpeed(enemy)).toBeCloseTo(1.19, 5);
  });

  it('awards +120 Cash and +30 Vex on GILDED_HUSK kill', () => {
    const sim = new SimulationLoop(4);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';
    const startCash = board.cash;
    const startVex = board.vex;

    const { enemy } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'GILDED_HUSK', 10, 1);
    expect(enemy.maxHp).toBe(1100);
    expect(enemy.armor).toBe(0.25);

    const events = applyEnemyDamage(board, enemy, 2000, { tick: 10 }, DEFAULT_MAP);
    expect(events.some((e) => e.type === 'ENEMY_KILLED')).toBe(true);
    expect(board.enemies).toHaveLength(0);
    expect(board.cash).toBe(startCash + 120);
    expect(board.vex).toBe(startVex + 30);
  });

  it('triggers VEXED_WARDEN 75%/50%/25% HP thresholds spawning 4 VEIL_STALKERs each and no shield regen', () => {
    const sim = new SimulationLoop(5);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';
    board.currentWave = 15;

    const { enemy: boss } = spawnEnemyOnBoard(board, DEFAULT_MAP, 'VEXED_WARDEN', 15, 1, 6.5);
    expect(boss.maxHp).toBe(3600);
    expect(boss.maxShield).toBe(900);

    // Drain shield first (900 dmg) + check no regen after 3 seconds
    applyEnemyDamage(board, boss, 900, { tick: 1 }, DEFAULT_MAP);
    expect(boss.shield).toBe(0);
    for (let i = 0; i < 180; i += 1) {
      sim.stepTick();
    }
    expect(boss.shield).toBe(0);

    const distAtThreshold = boss.distanceTraveled;

    // Hit HP down below 75% (2700): 950 pure dmg -> 2650 HP
    let events = applyEnemyDamage(
      board,
      boss,
      950,
      { pure: true, tick: 200 },
      DEFAULT_MAP,
    );
    expect(events.filter((e) => e.type === 'BOSS_THRESHOLD_TRIGGERED')).toHaveLength(1);
    let stalkers = board.enemies.filter((e) => e.type === 'VEIL_STALKER');
    expect(stalkers).toHaveLength(4);
    for (const s of stalkers) {
      expect(s.distanceTraveled).toBeCloseTo(distAtThreshold, 5);
    }

    // Hit down below 50% and 25% in separate hits -> 8 more stalkers (12 total)
    events = applyEnemyDamage(board, boss, 900, { pure: true, tick: 201 }, DEFAULT_MAP);
    expect(events.filter((e) => e.type === 'BOSS_THRESHOLD_TRIGGERED')).toHaveLength(1);
    events = applyEnemyDamage(board, boss, 900, { pure: true, tick: 202 }, DEFAULT_MAP);
    expect(events.filter((e) => e.type === 'BOSS_THRESHOLD_TRIGGERED')).toHaveLength(1);

    stalkers = board.enemies.filter((e) => e.type === 'VEIL_STALKER');
    expect(stalkers).toHaveLength(12);
  });

  it('transitions to VICTORY when Wave 15 finishes with all enemies cleared and HP > 0', () => {
    const sim = new SimulationLoop(6);
    const board = sim.getState().boards[0]!;
    board.status = 'PLAYING';
    board.currentWave = 15;
    board.waveTimerTicks = 0;
    board.spawnQueue = [];
    board.enemies = [];

    const events = sim.stepTick();
    expect(board.status).toBe('VICTORY');
    expect(events.some((e) => e.type === 'MATCH_ENDED' && e.status === 'VICTORY')).toBe(
      true,
    );
  });
});
