import { TOWER_ORDER, type TowerTypeId } from '../sim/data/towers';
import type { RunStats } from '../sim/state/types';
import { computeRunSoulsEarned } from '../sim/systems/economy';

export const PROFILE_STORAGE_KEY = 'vexed_profile_v2';
export const MAX_DECK_SLOTS = 4;

export type LanguageCode = 'EN' | 'NL';

export const TOWER_UNLOCK_COSTS: Readonly<Record<TowerTypeId, number>> = {
  CINDER_SPIRE: 0,
  TAR_CENSER: 0,
  SHARD_RAIL: 120,
  LANTERN_WARD: 150,
  BONE_REAPER: 180,
  HEX_CONDUIT: 220,
};

export interface ProfileSettings {
  language: LanguageCode;
  musicVolume: number;
  sfxVolume: number;
  muted: boolean;
  screenShake: boolean;
}

export interface PlayerProfile {
  souls: number;
  unlockedTowers: TowerTypeId[];
  deckSlotsUnlocked: number;
  deck: TowerTypeId[];
  bestWave: number;
  victories: number;
  fastestVictoryTicks: number | null;
  highestEco: number;
  settings: ProfileSettings;
}

const VALID_TOWER_SET = new Set<string>(TOWER_ORDER);

function isTowerId(value: unknown): value is TowerTypeId {
  return typeof value === 'string' && VALID_TOWER_SET.has(value);
}

export function createDefaultProfile(): PlayerProfile {
  return {
    souls: 0,
    unlockedTowers: ['CINDER_SPIRE', 'TAR_CENSER'],
    deckSlotsUnlocked: 2,
    deck: ['CINDER_SPIRE', 'TAR_CENSER'],
    bestWave: 0,
    victories: 0,
    fastestVictoryTicks: null,
    highestEco: 40,
    settings: {
      language: 'EN',
      musicVolume: 0.45,
      sfxVolume: 0.45,
      muted: false,
      screenShake: true,
    },
  };
}

export function sanitizeProfile(raw: Partial<PlayerProfile> | null | undefined): PlayerProfile {
  const def = createDefaultProfile();
  if (!raw || typeof raw !== 'object') return def;

  const unlockedSet = new Set<TowerTypeId>(['CINDER_SPIRE', 'TAR_CENSER']);
  if (Array.isArray(raw.unlockedTowers)) {
    for (const item of raw.unlockedTowers) {
      if (isTowerId(item)) unlockedSet.add(item);
    }
  }
  const unlockedTowers = TOWER_ORDER.filter((t) => unlockedSet.has(t));

  const slotsRaw =
    typeof raw.deckSlotsUnlocked === 'number' && Number.isFinite(raw.deckSlotsUnlocked)
      ? Math.round(raw.deckSlotsUnlocked)
      : 2;
  const deckSlotsUnlocked = Math.max(2, Math.min(MAX_DECK_SLOTS, slotsRaw));

  const deckList: TowerTypeId[] = [];
  if (Array.isArray(raw.deck)) {
    for (const item of raw.deck) {
      if (
        isTowerId(item) &&
        unlockedSet.has(item) &&
        !deckList.includes(item) &&
        deckList.length < deckSlotsUnlocked
      ) {
        deckList.push(item);
      }
    }
  }
  if (deckList.length === 0) {
    deckList.push('CINDER_SPIRE');
    if (deckSlotsUnlocked >= 2) {
      deckList.push('TAR_CENSER');
    }
  }

  const rawSettings: Partial<ProfileSettings> =
    raw.settings && typeof raw.settings === 'object' ? raw.settings : {};

  const clampVol = (v: unknown, fb: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fb;

  return {
    souls:
      typeof raw.souls === 'number' && Number.isFinite(raw.souls)
        ? Math.max(0, Math.round(raw.souls))
        : 0,
    unlockedTowers,
    deckSlotsUnlocked,
    deck: deckList,
    bestWave:
      typeof raw.bestWave === 'number' && Number.isFinite(raw.bestWave)
        ? Math.max(0, Math.min(15, Math.round(raw.bestWave)))
        : 0,
    victories:
      typeof raw.victories === 'number' && Number.isFinite(raw.victories)
        ? Math.max(0, Math.round(raw.victories))
        : 0,
    fastestVictoryTicks:
      typeof raw.fastestVictoryTicks === 'number' &&
      Number.isFinite(raw.fastestVictoryTicks)
        ? Math.max(1, Math.round(raw.fastestVictoryTicks))
        : null,
    highestEco:
      typeof raw.highestEco === 'number' && Number.isFinite(raw.highestEco)
        ? Math.max(40, Math.round(raw.highestEco))
        : 40,
    settings: {
      language: rawSettings.language === 'NL' ? 'NL' : 'EN',
      musicVolume: clampVol(rawSettings.musicVolume, def.settings.musicVolume),
      sfxVolume: clampVol(rawSettings.sfxVolume, def.settings.sfxVolume),
      muted: Boolean(rawSettings.muted),
      screenShake:
        typeof rawSettings.screenShake === 'boolean'
          ? rawSettings.screenShake
          : def.settings.screenShake,
    },
  };
}

export function loadProfile(): PlayerProfile {
  if (typeof window === 'undefined') {
    return createDefaultProfile();
  }
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return createDefaultProfile();
    return sanitizeProfile(JSON.parse(raw) as Partial<PlayerProfile>);
  } catch {
    return createDefaultProfile();
  }
}

export function saveProfile(profile: PlayerProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota / private-mode restrictions
  }
}

export interface MatchOutcomeInput {
  status: 'VICTORY' | 'DEFEAT';
  currentWave: number;
  stats: RunStats;
}

export interface MatchProfileRewardResult {
  profile: PlayerProfile;
  soulsEarned: number;
  newlyUnlockedSlots: number;
  isNewRecord: boolean;
}

export function computeUnlockedDeckSlots(waveReached: number, prevSlots: number): number {
  let target = Math.max(2, prevSlots);
  if (waveReached >= 5) {
    target = Math.max(target, 3);
  }
  if (waveReached >= 10) {
    target = Math.max(target, 4);
  }
  return Math.min(MAX_DECK_SLOTS, target);
}

export function applyMatchResultToProfile(
  profile: PlayerProfile,
  result: MatchOutcomeInput,
): MatchProfileRewardResult {
  const soulsEarned = computeRunSoulsEarned({
    currentWave: result.currentWave,
    status: result.status,
    stats: result.stats,
  });

  let isNewRecord = false;
  const nextBestWave = Math.max(profile.bestWave, result.currentWave);
  if (nextBestWave > profile.bestWave) {
    isNewRecord = true;
  }

  let nextVictories = profile.victories;
  let nextFastest = profile.fastestVictoryTicks;
  if (result.status === 'VICTORY') {
    nextVictories += 1;
    if (
      nextFastest === null ||
      (result.stats.runDurationTicks > 0 &&
        result.stats.runDurationTicks < nextFastest)
    ) {
      nextFastest = result.stats.runDurationTicks;
      isNewRecord = true;
    }
  }

  const nextHighestEco = Math.max(profile.highestEco, result.stats.maxEcoReached);
  if (nextHighestEco > profile.highestEco) {
    isNewRecord = true;
  }

  const nextSlots = computeUnlockedDeckSlots(
    result.currentWave,
    profile.deckSlotsUnlocked,
  );
  const newlyUnlockedSlots = Math.max(0, nextSlots - profile.deckSlotsUnlocked);

  const nextProfile: PlayerProfile = {
    ...profile,
    souls: profile.souls + soulsEarned,
    deckSlotsUnlocked: nextSlots,
    bestWave: nextBestWave,
    victories: nextVictories,
    fastestVictoryTicks: nextFastest,
    highestEco: nextHighestEco,
  };

  return {
    profile: nextProfile,
    soulsEarned,
    newlyUnlockedSlots,
    isNewRecord,
  };
}

export function unlockTowerInProfile(
  profile: PlayerProfile,
  towerType: TowerTypeId,
): { profile: PlayerProfile; unlocked: boolean } {
  if (profile.unlockedTowers.includes(towerType)) {
    return { profile, unlocked: false };
  }
  const cost = TOWER_UNLOCK_COSTS[towerType];
  if (profile.souls < cost) {
    return { profile, unlocked: false };
  }

  const unlockedSet = new Set<TowerTypeId>([...profile.unlockedTowers, towerType]);
  const nextUnlocked = TOWER_ORDER.filter((t) => unlockedSet.has(t));
  const nextDeck =
    profile.deck.length < profile.deckSlotsUnlocked
      ? [...profile.deck, towerType]
      : profile.deck;

  return {
    unlocked: true,
    profile: {
      ...profile,
      souls: profile.souls - cost,
      unlockedTowers: nextUnlocked,
      deck: nextDeck,
    },
  };
}

export function toggleTowerInDeck(
  profile: PlayerProfile,
  towerType: TowerTypeId,
): PlayerProfile {
  if (!profile.unlockedTowers.includes(towerType)) {
    return profile;
  }

  const inDeck = profile.deck.includes(towerType);
  if (inDeck) {
    if (profile.deck.length <= 1) {
      return profile;
    }
    return {
      ...profile,
      deck: profile.deck.filter((t) => t !== towerType),
    };
  }

  if (profile.deck.length >= profile.deckSlotsUnlocked) {
    return profile;
  }

  return {
    ...profile,
    deck: [...profile.deck, towerType],
  };
}

export function unlockAllInProfile(profile: PlayerProfile): PlayerProfile {
  const fullDeck = TOWER_ORDER.slice(0, MAX_DECK_SLOTS);
  const nextDeck =
    profile.deck.length === MAX_DECK_SLOTS
      ? profile.deck
      : Array.from(new Set([...profile.deck, ...fullDeck])).slice(0, MAX_DECK_SLOTS);

  return {
    ...profile,
    souls: Math.max(profile.souls, 500),
    unlockedTowers: [...TOWER_ORDER],
    deckSlotsUnlocked: MAX_DECK_SLOTS,
    deck: nextDeck,
  };
}

export function updateProfileSettings(
  profile: PlayerProfile,
  patch: Partial<ProfileSettings>,
): PlayerProfile {
  return {
    ...profile,
    settings: {
      ...profile.settings,
      ...patch,
    },
  };
}

export function getDailySeed(date = new Date()): number {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  return year * 10000 + month * 100 + day;
}

export function generateRandomSeed(): number {
  const raw = Math.floor(100000 + Math.random() * 89999999);
  return raw >>> 0;
}

export function parseSeedInput(raw: string, fallback: number): number {
  const digits = raw.replace(/\D+/g, '');
  if (!digits) return fallback >>> 0;
  const num = Number.parseInt(digits, 10);
  if (!Number.isFinite(num) || num <= 0) return fallback >>> 0;
  return num >>> 0;
}

export function formatDurationTicks(ticks: number): string {
  const totalSec = Math.max(0, Math.floor(ticks / 60));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}
