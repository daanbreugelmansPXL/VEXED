import { useState, type CSSProperties } from 'react';
import {
  MAX_DECK_SLOTS,
  generateRandomSeed,
  getDailySeed,
  parseSeedInput,
  type PlayerProfile,
} from '../profile/storage';
import { TOWER_DEFINITIONS } from '../sim/data/towers';
import { getStrings } from './i18n';
import {
  ASPECT_COLORS,
  IconArmory,
  IconBack,
  IconLock,
  IconPlay,
  IconWaveFlag,
  TowerEmblem,
} from './icons';
import styles from './PlaySelectScreen.module.css';

export interface PlaySelectScreenProps {
  profile: PlayerProfile;
  onBack: () => void;
  onOpenArmory: () => void;
  onLaunchCampaign: (seed: number) => void;
}

export function PlaySelectScreen({
  profile,
  onBack,
  onOpenArmory,
  onLaunchCampaign,
}: PlaySelectScreenProps) {
  const s = getStrings(profile.settings.language);
  const dailySeed = getDailySeed();
  const [seedInput, setSeedInput] = useState(String(dailySeed));
  const resolvedSeed = parseSeedInput(seedInput, dailySeed);
  const isDaily = resolvedSeed === dailySeed;

  return (
    <div className={styles.screen} role="main" aria-label="Select Mode">
      <div className={styles.scanlines} aria-hidden="true" />
      <div className={styles.panel}>
        <header className={styles.header}>
          <button type="button" className={styles.backBtn} onClick={onBack}>
            <IconBack size={16} />
            <span>{s.back}</span>
          </button>
          <h2 className={styles.title}>{s.play}</h2>
          <div className={styles.recordChip}>
            <span>
              {s.bestWave}: {profile.bestWave}/15
            </span>
            <span className={styles.dot}>·</span>
            <span>
              {s.victories}: {profile.victories}
            </span>
          </div>
        </header>

        <div className={styles.modesGrid}>
          <article className={`${styles.modeCard} ${styles.modeActive}`}>
            <div className={styles.modeHead}>
              <span className={styles.modeBadge}>MODE 01</span>
              <IconWaveFlag size={18} />
            </div>
            <h3 className={styles.modeTitle}>{s.campaign}</h3>
            <p className={styles.modeSub}>{s.campaignSub}</p>

            <div className={styles.seedBox}>
              <div className={styles.seedBtns}>
                <button
                  type="button"
                  className={`${styles.seedBtn} ${isDaily ? styles.seedBtnOn : ''}`}
                  onClick={() => setSeedInput(String(dailySeed))}
                >
                  {s.dailySeed}
                </button>
                <button
                  type="button"
                  className={styles.seedBtn}
                  onClick={() => setSeedInput(String(generateRandomSeed()))}
                >
                  {s.random}
                </button>
              </div>
              <label className={styles.seedField}>
                <span>{s.customSeed}</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={seedInput}
                  onChange={(e) => setSeedInput(e.target.value.replace(/\D+/g, ''))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      onLaunchCampaign(resolvedSeed);
                    }
                  }}
                  aria-label="Custom seed"
                />
              </label>
            </div>
          </article>

          <article className={`${styles.modeCard} ${styles.modeLocked}`}>
            <div className={styles.modeHead}>
              <span className={styles.modeBadge}>MODE 02</span>
              <IconLock size={16} />
            </div>
            <h3 className={styles.modeTitle}>{s.endless}</h3>
            <span className={styles.comingSoon}>{s.comingSoon}</span>
          </article>

          <article className={`${styles.modeCard} ${styles.modeLocked}`}>
            <div className={styles.modeHead}>
              <span className={styles.modeBadge}>MODE 03</span>
              <IconLock size={16} />
            </div>
            <h3 className={styles.modeTitle}>{s.duel}</h3>
            <span className={styles.comingSoon}>{s.comingSoon}</span>
          </article>
        </div>

        <footer className={styles.footer}>
          <div className={styles.deckStrip}>
            <div className={styles.deckMeta}>
              <span className={styles.deckTitle}>{s.activeDeck}</span>
              <button type="button" className={styles.editDeckBtn} onClick={onOpenArmory}>
                <IconArmory size={14} />
                <span>{s.editDeck}</span>
              </button>
            </div>
            <div className={styles.slotRow}>
              {Array.from({ length: MAX_DECK_SLOTS }, (_, idx) => {
                const locked = idx >= profile.deckSlotsUnlocked;
                const towerId = !locked ? profile.deck[idx] : undefined;
                const def = towerId ? TOWER_DEFINITIONS[towerId] : null;
                return (
                  <div
                    key={idx}
                    className={`${styles.deckSlot} ${locked ? styles.slotLocked : ''}`}
                    style={
                      def
                        ? ({
                            '--slot-accent': ASPECT_COLORS[def.aspect],
                          } as CSSProperties)
                        : undefined
                    }
                  >
                    {locked ? (
                      <>
                        <IconLock size={14} />
                        <span className={styles.slotHint}>
                          {idx === 2 ? s.unlockWave5 : s.unlockWave10}
                        </span>
                      </>
                    ) : def ? (
                      <>
                        <TowerEmblem type={def.id} size={28} />
                        <span className={styles.slotName}>{def.name}</span>
                      </>
                    ) : (
                      <span className={styles.slotEmpty}>—</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            className={styles.launchBtn}
            onClick={() => onLaunchCampaign(resolvedSeed)}
          >
            <IconPlay size={18} />
            <span>{s.launch}</span>
          </button>
        </footer>
      </div>
    </div>
  );
}
