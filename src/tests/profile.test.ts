import { describe, expect, it } from 'vitest';
import {
  applyMatchResultToProfile,
  createDefaultProfile,
  sanitizeProfile,
  toggleTowerInDeck,
  unlockAllInProfile,
  unlockTowerInProfile,
} from '../profile/storage';

const SAMPLE_STATS = {
  totalKills: 80,
  vexedKills: 20,
  maxEcoReached: 112,
  chemistryProcs: 10,
  contractsCompleted: 0,
  contractsFullCleared: 0,
  evolutionsUnlocked: 1,
  powersUsed: 3,
  totalDamageDealt: 5000,
  runDurationTicks: 18000,
};

describe('Player profile, Souls unlocks, and 4-Slot Deck', () => {
  it('starts with 2 slots, 2 starter towers, and 0 Souls', () => {
    const p = createDefaultProfile();
    expect(p.souls).toBe(0);
    expect(p.deckSlotsUnlocked).toBe(2);
    expect(p.unlockedTowers).toEqual(['CINDER_SPIRE', 'TAR_CENSER']);
    expect(p.deck).toEqual(['CINDER_SPIRE', 'TAR_CENSER']);
    expect(p.settings.language).toBe('EN');
  });

  it('unlocks Deck Slot 3 at Wave 5 and Deck Slot 4 at Wave 10 while awarding Souls', () => {
    const p0 = createDefaultProfile();

    const r1 = applyMatchResultToProfile(p0, {
      status: 'DEFEAT',
      currentWave: 5,
      stats: SAMPLE_STATS,
    });
    expect(r1.soulsEarned).toBe(85); // 5*15 + 20*0.5
    expect(r1.newlyUnlockedSlots).toBe(1);
    expect(r1.profile.deckSlotsUnlocked).toBe(3);
    expect(r1.profile.souls).toBe(85);
    expect(r1.profile.bestWave).toBe(5);

    const r2 = applyMatchResultToProfile(r1.profile, {
      status: 'VICTORY',
      currentWave: 15,
      stats: SAMPLE_STATS,
    });
    expect(r2.soulsEarned).toBe(355); // 15*15 + 120 + 20*0.5
    expect(r2.newlyUnlockedSlots).toBe(1);
    expect(r2.profile.deckSlotsUnlocked).toBe(4);
    expect(r2.profile.souls).toBe(440);
    expect(r2.profile.victories).toBe(1);
    expect(r2.profile.fastestVictoryTicks).toBe(18000);
  });

  it('enforces Souls cost when unlocking towers and respects deck slot limits', () => {
    let p = { ...createDefaultProfile(), souls: 130, deckSlotsUnlocked: 3 };

    // Cannot afford HEX_CONDUIT (220)
    const fail = unlockTowerInProfile(p, 'HEX_CONDUIT');
    expect(fail.unlocked).toBe(false);
    expect(fail.profile.souls).toBe(130);

    // Can afford SHARD_RAIL (120) -> auto-equips into open slot 3
    const ok = unlockTowerInProfile(p, 'SHARD_RAIL');
    expect(ok.unlocked).toBe(true);
    p = ok.profile;
    expect(p.souls).toBe(10);
    expect(p.unlockedTowers).toContain('SHARD_RAIL');
    expect(p.deck).toEqual(['CINDER_SPIRE', 'TAR_CENSER', 'SHARD_RAIL']);

    // Cannot equip locked tower
    const lockedAttempt = toggleTowerInDeck(p, 'BONE_REAPER');
    expect(lockedAttempt.deck).toEqual(['CINDER_SPIRE', 'TAR_CENSER', 'SHARD_RAIL']);

    // Can remove until 1 remains, never 0
    p = toggleTowerInDeck(p, 'TAR_CENSER');
    p = toggleTowerInDeck(p, 'SHARD_RAIL');
    expect(p.deck).toEqual(['CINDER_SPIRE']);
    p = toggleTowerInDeck(p, 'CINDER_SPIRE');
    expect(p.deck).toEqual(['CINDER_SPIRE']);
  });

  it('unlocks all towers and 4 slots via unlockAllInProfile and sanitizes corrupt data', () => {
    const dev = unlockAllInProfile(createDefaultProfile());
    expect(dev.deckSlotsUnlocked).toBe(4);
    expect(dev.unlockedTowers).toHaveLength(6);
    expect(dev.deck).toHaveLength(4);

    const sanitized = sanitizeProfile({
      deckSlotsUnlocked: 2,
      unlockedTowers: ['CINDER_SPIRE'],
      deck: ['HEX_CONDUIT', 'CINDER_SPIRE', 'TAR_CENSER', 'SHARD_RAIL'],
    });
    expect(sanitized.deck.length).toBeLessThanOrEqual(2);
    expect(sanitized.deck).toEqual(['CINDER_SPIRE', 'TAR_CENSER']);
  });
});
