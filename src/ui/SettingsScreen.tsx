import type { LanguageCode, ProfileSettings } from '../profile/storage';
import { getStrings } from './i18n';
import { IconBack } from './icons';
import styles from './SettingsScreen.module.css';

export interface SettingsScreenProps {
  settings: ProfileSettings;
  onBack: () => void;
  onUpdateSettings: (patch: Partial<ProfileSettings>) => void;
  onUnlockAll: () => void;
  onResetProfile: () => void;
}

export function SettingsScreen({
  settings,
  onBack,
  onUpdateSettings,
  onUnlockAll,
  onResetProfile,
}: SettingsScreenProps) {
  const s = getStrings(settings.language);

  const toggleLanguage = (lang: LanguageCode) => {
    onUpdateSettings({ language: lang });
  };

  return (
    <div className={styles.screen} role="main" aria-label="Settings">
      <div className={styles.scanlines} aria-hidden="true" />
      <div className={styles.panel}>
        <header className={styles.header}>
          <button type="button" className={styles.backBtn} onClick={onBack}>
            <IconBack size={16} />
            <span>{s.back}</span>
          </button>
          <h2 className={styles.title}>{s.settings}</h2>
          <span className={styles.spacer} aria-hidden="true" />
        </header>

        <div className={styles.rows}>
          <label className={styles.row}>
            <span className={styles.label}>{s.musicVolume}</span>
            <div className={styles.sliderGroup}>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(settings.musicVolume * 100)}
                onChange={(e) =>
                  onUpdateSettings({ musicVolume: Number(e.target.value) / 100 })
                }
              />
              <span className={styles.pct}>{Math.round(settings.musicVolume * 100)}%</span>
            </div>
          </label>

          <label className={styles.row}>
            <span className={styles.label}>{s.sfxVolume}</span>
            <div className={styles.sliderGroup}>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(settings.sfxVolume * 100)}
                onChange={(e) =>
                  onUpdateSettings({ sfxVolume: Number(e.target.value) / 100 })
                }
              />
              <span className={styles.pct}>{Math.round(settings.sfxVolume * 100)}%</span>
            </div>
          </label>

          <div className={styles.row}>
            <span className={styles.label}>{s.muteAll}</span>
            <button
              type="button"
              className={`${styles.toggleBtn} ${settings.muted ? styles.toggleOnRed : ''}`}
              onClick={() => onUpdateSettings({ muted: !settings.muted })}
            >
              {settings.muted ? s.on : s.off}
            </button>
          </div>

          <div className={styles.row}>
            <span className={styles.label}>{s.language}</span>
            <div className={styles.langGroup}>
              <button
                type="button"
                className={`${styles.toggleBtn} ${
                  settings.language === 'EN' ? styles.toggleOnCyan : ''
                }`}
                onClick={() => toggleLanguage('EN')}
              >
                EN
              </button>
              <button
                type="button"
                className={`${styles.toggleBtn} ${
                  settings.language === 'NL' ? styles.toggleOnCyan : ''
                }`}
                onClick={() => toggleLanguage('NL')}
              >
                NL
              </button>
            </div>
          </div>

          <div className={styles.row}>
            <span className={styles.label}>{s.screenShake}</span>
            <button
              type="button"
              className={`${styles.toggleBtn} ${
                settings.screenShake ? styles.toggleOnCyan : ''
              }`}
              onClick={() => onUpdateSettings({ screenShake: !settings.screenShake })}
            >
              {settings.screenShake ? s.on : s.off}
            </button>
          </div>
        </div>

        <section className={styles.devSection} aria-label="Developer tools">
          <div className={styles.devHeader}>{s.devTools}</div>
          <div className={styles.devBtns}>
            <button type="button" className={styles.devUnlockBtn} onClick={onUnlockAll}>
              {s.unlockAll}
            </button>
            <button type="button" className={styles.devResetBtn} onClick={onResetProfile}>
              {s.resetProfile}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
