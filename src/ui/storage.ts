import type { RunStats } from '../sim/state/types';

export const BEST_RUN_STORAGE_KEY = 'vexed_best_run';

export interface BestRunRecord {
  bestWave: number;
  victories: number;
  fastestVictoryTicks: number | null;
  highestEco: number;
  runsPlayed: number;
}

const DEFAULT_BEST_RUN: BestRunRecord = {
  bestWave: 0,
  victories: 0,
  fastestVictoryTicks: null,
  highestEco: 40,
  runsPlayed: 0,
};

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

export function loadBestRun(): BestRunRecord {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_BEST_RUN };
  }
  try {
    const raw = window.localStorage.getItem(BEST_RUN_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_BEST_RUN };
    const parsed = JSON.parse(raw) as Partial<BestRunRecord>;
    return {
      bestWave:
        typeof parsed.bestWave === 'number' && Number.isFinite(parsed.bestWave)
          ? parsed.bestWave
          : 0,
      victories:
        typeof parsed.victories === 'number' && Number.isFinite(parsed.victories)
          ? parsed.victories
          : 0,
      fastestVictoryTicks:
        typeof parsed.fastestVictoryTicks === 'number' &&
        Number.isFinite(parsed.fastestVictoryTicks)
          ? parsed.fastestVictoryTicks
          : null,
      highestEco:
        typeof parsed.highestEco === 'number' && Number.isFinite(parsed.highestEco)
          ? parsed.highestEco
          : 40,
      runsPlayed:
        typeof parsed.runsPlayed === 'number' && Number.isFinite(parsed.runsPlayed)
          ? parsed.runsPlayed
          : 0,
    };
  } catch {
    return { ...DEFAULT_BEST_RUN };
  }
}

export function saveBestRunAfterMatch(
  status: 'VICTORY' | 'DEFEAT',
  currentWave: number,
  stats: RunStats,
): { record: BestRunRecord; isNewRecord: boolean } {
  const prev = loadBestRun();
  let isNewRecord = false;

  const nextBestWave = Math.max(prev.bestWave, currentWave);
  if (nextBestWave > prev.bestWave) {
    isNewRecord = true;
  }

  let nextFastest = prev.fastestVictoryTicks;
  let nextVictories = prev.victories;
  if (status === 'VICTORY') {
    nextVictories += 1;
    if (
      nextFastest === null ||
      (stats.runDurationTicks > 0 && stats.runDurationTicks < nextFastest)
    ) {
      nextFastest = stats.runDurationTicks;
      isNewRecord = true;
    }
  }

  const nextHighestEco = Math.max(prev.highestEco, stats.maxEcoReached);
  if (nextHighestEco > prev.highestEco) {
    isNewRecord = true;
  }

  const record: BestRunRecord = {
    bestWave: nextBestWave,
    victories: nextVictories,
    fastestVictoryTicks: nextFastest,
    highestEco: nextHighestEco,
    runsPlayed: prev.runsPlayed + 1,
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(BEST_RUN_STORAGE_KEY, JSON.stringify(record));
    } catch {
      // Ignore storage failures
    }
  }

  return { record, isNewRecord };
}
