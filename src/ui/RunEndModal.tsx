import type { RunStats } from '../sim/state/types';
import styles from './RunEndModal.module.css';
import { formatDurationTicks } from './storage';

export interface RunEndModalProps {
  status: 'VICTORY' | 'DEFEAT';
  seed: number;
  currentWave: number;
  maxWaves: number;
  hp: number;
  maxHp: number;
  stats: RunStats;
  isNewRecord: boolean;
  onRetrySameSeed: () => void;
  onNewRandomSeed: () => void;
  onMainMenu: () => void;
}

export function RunEndModal({
  status,
  seed,
  currentWave,
  maxWaves,
  hp,
  maxHp,
  stats,
  isNewRecord,
  onRetrySameSeed,
  onNewRandomSeed,
  onMainMenu,
}: RunEndModalProps) {
  const isVictory = status === 'VICTORY';

  return (
    <div className={styles.backdrop} role="dialog" aria-modal="true" aria-label="Run Summary">
      <div className={`${styles.card} ${isVictory ? styles.cardVictory : styles.cardDefeat}`}>
        <header className={styles.header}>
          <div>
            <div className={styles.badgeRow}>
              <span className={styles.seedBadge}>SEED #{seed}</span>
              {isNewRecord ? <span className={styles.recordBadge}>NEW RECORD</span> : null}
            </div>
            <h2
              className={`${styles.title} ${
                isVictory ? styles.titleVictory : styles.titleDefeat
              }`}
            >
              {isVictory
                ? 'SANCTUM HELD'
                : `SANCTUM BREACHED — WAVE ${currentWave}/${maxWaves}`}
            </h2>
          </div>
          <div className={styles.hpReadout}>
            <span className={styles.hpLabel}>SANCTUM HP</span>
            <span className={styles.hpValue}>
              {hp}/{maxHp}
            </span>
          </div>
        </header>

        <div className={styles.statsGrid}>
          <div className={styles.statCell}>
            <span className={styles.statLabel}>RUNTIME</span>
            <span className={styles.statValue}>
              {formatDurationTicks(stats.runDurationTicks)}
            </span>
          </div>
          <div className={styles.statCell}>
            <span className={styles.statLabel}>PEAK ECO</span>
            <span className={`${styles.statValue} ${styles.gold}`}>
              +{stats.maxEcoReached}
            </span>
          </div>
          <div className={styles.statCell}>
            <span className={styles.statLabel}>KILLS</span>
            <span className={styles.statValue}>{stats.totalKills}</span>
          </div>
          <div className={styles.statCell}>
            <span className={styles.statLabel}>VEXED KILLS</span>
            <span className={`${styles.statValue} ${styles.violet}`}>
              {stats.vexedKills}
            </span>
          </div>
          <div className={styles.statCell}>
            <span className={styles.statLabel}>CHEMISTRY PROCS</span>
            <span className={`${styles.statValue} ${styles.cyan}`}>
              {stats.chemistryProcs}
            </span>
          </div>
          <div className={styles.statCell}>
            <span className={styles.statLabel}>HEX CONTRACTS</span>
            <span className={styles.statValue}>
              {stats.contractsCompleted} ({stats.contractsFullCleared} FULL)
            </span>
          </div>
          <div className={styles.statCell}>
            <span className={styles.statLabel}>EVOLUTIONS</span>
            <span className={styles.statValue}>{stats.evolutionsUnlocked}</span>
          </div>
          <div className={styles.statCell}>
            <span className={styles.statLabel}>POWERS USED</span>
            <span className={styles.statValue}>{stats.powersUsed}</span>
          </div>
          <div className={styles.statCell}>
            <span className={styles.statLabel}>TOTAL DAMAGE</span>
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
            RETRY SAME SEED
          </button>
          <button type="button" className={styles.btn} onClick={onNewRandomSeed}>
            NEW RANDOM SEED
          </button>
          <button type="button" className={styles.btn} onClick={onMainMenu}>
            MAIN MENU
          </button>
        </div>
      </div>
    </div>
  );
}
