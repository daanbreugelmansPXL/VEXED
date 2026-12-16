import type { LanguageCode } from '../profile/storage';
import { getStrings } from './i18n';
import { IconArmory, IconPlay, IconSettings, IconSoulCoin } from './icons';
import styles from './HomeScreen.module.css';

export interface HomeScreenProps {
  souls: number;
  lang: LanguageCode;
  onPlay: () => void;
  onArmory: () => void;
  onSettings: () => void;
}

export function HomeScreen({
  souls,
  lang,
  onPlay,
  onArmory,
  onSettings,
}: HomeScreenProps) {
  const s = getStrings(lang);

  return (
    <div className={styles.screen} role="main" aria-label="VEXED Home">
      <div className={styles.scanlines} aria-hidden="true" />
      <div className={styles.vignette} aria-hidden="true" />

      <div className={styles.content}>
        <div className={styles.heroBlock}>
          <div className={styles.chromeTag}>SANCTUM PROTOCOL // PSP-07</div>
          <h1 className={styles.logo}>VEXED</h1>
          <p className={styles.tagline}>{s.tagline}</p>
        </div>

        <nav className={styles.menuStack} aria-label="Main menu">
          <button
            type="button"
            className={`${styles.pspBtn} ${styles.pspPrimary}`}
            onClick={onPlay}
          >
            <span className={styles.btnAccent} aria-hidden="true" />
            <span className={styles.btnIcon}>
              <IconPlay size={20} />
            </span>
            <span className={styles.btnLabel}>{s.play}</span>
          </button>

          <button type="button" className={styles.pspBtn} onClick={onArmory}>
            <span className={styles.btnAccent} aria-hidden="true" />
            <span className={styles.btnIcon}>
              <IconArmory size={20} />
            </span>
            <span className={styles.btnLabel}>{s.armory}</span>
            <span className={styles.soulsPill}>
              <IconSoulCoin size={14} />
              <span>{souls}</span>
            </span>
          </button>

          <button type="button" className={styles.pspBtn} onClick={onSettings}>
            <span className={styles.btnAccent} aria-hidden="true" />
            <span className={styles.btnIcon}>
              <IconSettings size={20} />
            </span>
            <span className={styles.btnLabel}>{s.settings}</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
