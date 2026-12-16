import { useState } from 'react';
import styles from './StartOverlay.module.css';
import {
  formatDurationTicks,
  generateRandomSeed,
  getDailySeed,
  parseSeedInput,
  type BestRunRecord,
} from './storage';

export interface StartOverlayProps {
  initialSeed: number;
  bestRun: BestRunRecord;
  onStartRun: (seed: number) => void;
}

export function StartOverlay({
  initialSeed,
  bestRun,
  onStartRun,
}: StartOverlayProps) {
  const dailySeed = getDailySeed();
  const [seedInput, setSeedInput] = useState(String(initialSeed));
  const resolvedSeed = parseSeedInput(seedInput, dailySeed);
  const isDaily = resolvedSeed === dailySeed;

  return (
    <div className={styles.backdrop} role="dialog" aria-modal="true" aria-label="Start VEXED">
      <div className={styles.card}>
        <header className={styles.header}>
          <div className={styles.titleBlock}>
            <div className={styles.accentBar} aria-hidden="true" />
            <div>
              <h1 className={styles.title}>VEXED</h1>
              <p className={styles.tagline}>Build. Curse. Break.</p>
            </div>
          </div>
          <span className={styles.modeBadge}>1P SANCTUM · 15 WAVES</span>
        </header>

        <section className={styles.section} aria-label="Seed selection">
          <div className={styles.sectionHeader}>
            <span className={styles.sectionLabel}>SANCTUM SEED</span>
            <span className={styles.seedPreview}>#{resolvedSeed}</span>
          </div>
          <div className={styles.seedControls}>
            <button
              type="button"
              className={`${styles.seedBtn} ${isDaily ? styles.seedBtnActive : ''}`}
              onClick={() => setSeedInput(String(dailySeed))}
            >
              DAILY SEED
            </button>
            <button
              type="button"
              className={styles.seedBtn}
              onClick={() => setSeedInput(String(generateRandomSeed()))}
            >
              RANDOM
            </button>
            <label className={styles.inputGroup}>
              <span className={styles.inputLabel}>CUSTOM</span>
              <input
                type="text"
                inputMode="numeric"
                className={styles.seedInput}
                value={seedInput}
                onChange={(e) => setSeedInput(e.target.value.replace(/\D+/g, ''))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    onStartRun(resolvedSeed);
                  }
                }}
                placeholder={String(dailySeed)}
                aria-label="Custom numeric seed"
              />
            </label>
          </div>
        </section>

        <section className={styles.bestRunCard} aria-label="Local best run">
          <div className={styles.bestTitle}>LOCAL BEST RUN</div>
          <div className={styles.bestGrid}>
            <div className={styles.bestCell}>
              <span className={styles.bestLabel}>BEST WAVE</span>
              <span className={styles.bestVal}>{bestRun.bestWave}/15</span>
            </div>
            <div className={styles.bestCell}>
              <span className={styles.bestLabel}>VICTORIES</span>
              <span className={`${styles.bestVal} ${styles.cyan}`}>
                {bestRun.victories}
              </span>
            </div>
            <div className={styles.bestCell}>
              <span className={styles.bestLabel}>FASTEST WIN</span>
              <span className={styles.bestVal}>
                {bestRun.fastestVictoryTicks !== null
                  ? formatDurationTicks(bestRun.fastestVictoryTicks)
                  : '—'}
              </span>
            </div>
            <div className={styles.bestCell}>
              <span className={styles.bestLabel}>HIGHEST ECO</span>
              <span className={`${styles.bestVal} ${styles.gold}`}>
                +{bestRun.highestEco}
              </span>
            </div>
          </div>
        </section>

        <button
          type="button"
          className={styles.startBtn}
          onClick={() => onStartRun(resolvedSeed)}
        >
          ENTER SANCTUM
        </button>

        <div className={styles.hotkeysBar}>
          [1–6] Towers · [Q/W/E] Powers · [T] Soul Tithe · [N] Next Wave · [Space] Pause · [M] Mute
        </div>
      </div>
    </div>
  );
}
