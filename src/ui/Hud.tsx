import type { LanguageCode } from '../profile/storage';
import type { BoardStatus, SimSpeed } from '../sim/state/types';
import { ECO_INTERVAL_TICKS } from '../sim/systems/economy';
import { getStrings } from './i18n';
import {
  IconAudioOff,
  IconAudioOn,
  IconFastForward,
  IconHeartCore,
  IconHome,
  IconNextWave,
  IconPause,
  IconPlay,
  IconSoulCoin,
  IconVexOrb,
  IconWaveFlag,
} from './icons';
import styles from './Hud.module.css';

export interface HudProps {
  lang: LanguageCode;
  status: BoardStatus;
  currentWave: number;
  maxWaves: number;
  waveTimerTicks: number;
  ecoTimerTicks: number;
  cash: number;
  eco: number;
  vex: number;
  maxVex: number;
  hp: number;
  canEarlyCall: boolean;
  earlyCallBonusCash: number;
  paused: boolean;
  speed: SimSpeed;
  muted: boolean;
  onCallWaveEarly: () => void;
  onTogglePause: () => void;
  onToggleSpeed: () => void;
  onToggleMute: () => void;
  onHome: () => void;
}

function formatClock(ticks: number): string {
  const totalSec = Math.max(0, Math.ceil(ticks / 60));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function Hud({
  lang,
  status,
  currentWave,
  maxWaves,
  waveTimerTicks,
  ecoTimerTicks,
  cash,
  eco,
  vex,
  maxVex,
  hp,
  canEarlyCall,
  earlyCallBonusCash,
  paused,
  speed,
  muted,
  onCallWaveEarly,
  onTogglePause,
  onToggleSpeed,
  onToggleMute,
  onHome,
}: HudProps) {
  const s = getStrings(lang);

  const ecoFrac = Math.max(
    0,
    Math.min(1, (ECO_INTERVAL_TICKS - ecoTimerTicks) / ECO_INTERVAL_TICKS),
  );
  const ringR = 9;
  const ringCirc = 2 * Math.PI * ringR;
  const ringOffset = ringCirc * (1 - ecoFrac);
  const vexPct = Math.max(0, Math.min(100, Math.round((vex / maxVex) * 100)));

  return (
    <header className={styles.topHud} aria-label="Match HUD">
      {/* Top-Left: 3 Iconic Core Meters */}
      <div className={styles.leftCluster}>
        <div className={styles.meterPill} title="Sanctum HP">
          <IconHeartCore size={18} />
          <span className={`${styles.meterVal} ${styles.hpVal}`}>{hp}</span>
        </div>

        <div className={styles.divider} aria-hidden="true" />

        <div className={styles.meterPill} title={`Cash · ${s.ecoCycle} +${eco}`}>
          <IconSoulCoin size={18} />
          <span className={`${styles.meterVal} ${styles.cashVal}`}>{cash}</span>
          <div className={styles.ecoWrap}>
            <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
              <circle
                cx="12"
                cy="12"
                r={ringR}
                fill="none"
                stroke="rgba(224,169,109,0.2)"
                strokeWidth="2.5"
              />
              <circle
                cx="12"
                cy="12"
                r={ringR}
                fill="none"
                stroke="#E0A96D"
                strokeWidth="2.5"
                strokeDasharray={ringCirc}
                strokeDashoffset={ringOffset}
                strokeLinecap="butt"
                transform="rotate(-90 12 12)"
              />
            </svg>
            <span className={styles.ecoVal}>+{eco}</span>
          </div>
        </div>

        <div className={styles.divider} aria-hidden="true" />

        <div className={styles.meterPill} title={s.vexPower}>
          <IconVexOrb size={18} />
          <span className={`${styles.meterVal} ${styles.vexVal}`}>{vexPct}%</span>
        </div>
      </div>

      {/* Top-Right: Wave Counter + Icon Controls */}
      <div className={styles.rightCluster}>
        <div className={styles.wavePill}>
          <IconWaveFlag size={15} />
          {status === 'PREP' ? (
            <span className={styles.prepText}>
              {s.prep} {formatClock(waveTimerTicks)}
            </span>
          ) : (
            <span className={styles.waveText}>
              {s.wave} {currentWave}/{maxWaves}
            </span>
          )}
        </div>

        <button
          type="button"
          className={`${styles.iconBtn} ${canEarlyCall ? styles.iconBtnReady : ''}`}
          disabled={!canEarlyCall}
          onClick={onCallWaveEarly}
          title={`${s.nextWave} [N]`}
          aria-label={s.nextWave}
        >
          <IconNextWave size={16} />
          {status === 'PLAYING' && canEarlyCall && earlyCallBonusCash > 0 ? (
            <span className={styles.bonusBadge}>+{earlyCallBonusCash}</span>
          ) : (
            <span className={styles.hotkeyPip}>N</span>
          )}
        </button>

        <button
          type="button"
          className={`${styles.iconBtn} ${speed === 2 ? styles.iconBtnActive : ''}`}
          onClick={onToggleSpeed}
          title={`Speed ${speed}×`}
          aria-label={`Speed ${speed}x`}
        >
          <IconFastForward size={15} />
          <span className={styles.speedText}>{speed}×</span>
        </button>

        <button
          type="button"
          className={`${styles.iconBtn} ${paused ? styles.iconBtnPaused : ''}`}
          onClick={onTogglePause}
          aria-pressed={paused}
          title="Pause / Play [Space]"
          aria-label="Pause or Play"
        >
          {paused ? <IconPlay size={16} /> : <IconPause size={16} />}
        </button>

        <button
          type="button"
          className={`${styles.iconBtn} ${muted ? styles.iconBtnMuted : ''}`}
          onClick={onToggleMute}
          aria-pressed={muted}
          title="Audio [M]"
          aria-label="Toggle Audio"
        >
          {muted ? <IconAudioOff size={16} /> : <IconAudioOn size={16} />}
        </button>

        <button
          type="button"
          className={styles.iconBtn}
          onClick={onHome}
          title={s.home}
          aria-label={s.home}
        >
          <IconHome size={16} />
        </button>
      </div>
    </header>
  );
}
