import { formatDurationTicks, type LanguageCode } from '../profile/storage';
import type { RunStats } from '../sim/state/types';
import { getStrings } from './i18n';
import { IconArmory, IconHome, IconSoulCoin } from './icons';
import styles from './RunEndModal.module.css';

export interface RunEndModalProps {
  lang: LanguageCode;
  status: 'VICTORY' | 'DEFEAT';
  seed: number;
  currentWave: number;
  maxWaves: number;
  hp: number;
  maxHp: number;
  stats: RunStats;
  soulsEarned: number;
  newlyUnlockedSlots: number;
  isNewRecord: boolean;
  onRetrySameSeed: () => void;
  onArmory: () => void;
  onHome: () => void;
}

export function RunEndModal({
  lang,
  status,
  seed,
  currentWave,
  maxWaves,
  hp,
  maxHp,
  stats,
  soulsEarned,
  newlyUnlockedSlots,
  isNewRecord,
  onRetrySameSeed,
  onArmory,
  onHome,
}: RunEndModalProps) {
  const s = getStrings(lang);
  const isVictory = status === 'VICTORY';

  return (
    <div className={styles.backdrop} role="dialog" aria-modal="true" aria-label="Run Summary">
      <div className={`${styles.card} ${isVictory ? styles.cardVictory : styles.cardDefeat}`}>
        <header className={styles.header}>
          <div>
            <div className={styles.badgeRow}>
              <span className={styles.seedBadge}>#{seed}</span>
              {isNewRecord ? <span className={styles.recordBadge}>{s.newRecord}</span> : null}
            </div>
            <h2
              className={`${styles.title} ${
                isVictory ? styles.titleVictory : styles.titleDefeat
              }`}
            >
              {isVictory
                ? s.sanctumHeld
                : `${s.sanctumBreached} — ${s.wave} ${currentWave}/${maxWaves}`}
            </h2>
          </div>
          <div className={styles.hpReadout}>
            <span className={styles.hpLabel}>HP</span>
            <span className={styles.hpValue}>
              {hp}/{maxHp}
            </span>
          </div>
        </header>

        <div className={styles.rewardBanner}>
          <div className={styles.soulsEarned}>
            <IconSoulCoin size={18} />
            <span>+{soulsEarned} {s.souls}</span>
          </div>
          {newlyUnlockedSlots > 0 ? (
            <span className={styles.slotUnlockedBadge}>{s.newSlotUnlocked}</span>
          ) : null}
        </div>

        <div className={styles.statsGrid}>
          <div className={styles.statCell}>
            <span className={styles.statLabel}>{s.runtime}</span>
            <span className={styles.statValue}>
              {formatDurationTicks(stats.runDurationTicks)}
            </span>
          </div>
          <div className={styles.statCell}>
            <span className={styles.statLabel}>{s.peakEco}</span>
            <span className={`${styles.statValue} ${styles.gold}`}>
              +{stats.maxEcoReached}
            </span>
          </div>
          <div className={styles.statCell}>
            <span className={styles.statLabel}>{s.kills}</span>
            <span className={styles.statValue}>{stats.totalKills}</span>
          </div>
          <div className={styles.statCell}>
            <span className={styles.statLabel}>{s.vexKills}</span>
            <span className={`${styles.statValue} ${styles.violet}`}>
              {stats.vexedKills}
            </span>
          </div>
          <div className={styles.statCell}>
            <span className={styles.statLabel}>{s.chemProcs}</span>
            <span className={`${styles.statValue} ${styles.cyan}`}>
              {stats.chemistryProcs}
            </span>
          </div>
          <div className={styles.statCell}>
            <span className={styles.statLabel}>{s.totalDmg}</span>
            <span className={styles.statValue}>
              {Math.round(stats.totalDamageDealt).toLocaleString()}
            </span>
          </div>
        </div>

        <div className={styles.actions}>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            onClick={onRetrySameSeed}
          >
            {s.retry}
          </button>
          <button type="button" className={styles.btn} onClick={onArmory}>
            <IconArmory size={14} />
            <span>{s.armory}</span>
          </button>
          <button type="button" className={styles.btn} onClick={onHome}>
            <IconHome size={14} />
            <span>{s.home}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
