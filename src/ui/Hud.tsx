import type { HoveredTile } from '../render/BoardRenderer';
import { getWaveDefinition, type WavePreviewTag } from '../sim/data/waves';
import type { BoardStatus, SimSpeed } from '../sim/state/types';
import { ECO_INTERVAL_TICKS, TITHE_COOLDOWN_TICKS } from '../sim/systems/economy';
import styles from './Hud.module.css';

export interface HudProps {
  tick: number;
  status: BoardStatus;
  currentWave: number;
  maxWaves: number;
  waveTimerTicks: number;
  ecoTimerTicks: number;
  titheCooldownTicks: number;
  cash: number;
  eco: number;
  vex: number;
  maxVex: number;
  hp: number;
  maxHp: number;
  canTithe: boolean;
  canEarlyCall: boolean;
  earlyCallBonusCash: number;
  paused: boolean;
  speed: SimSpeed;
  hoveredTile: HoveredTile | null;
  onTriggerTithe: () => void;
  onCallWaveEarly: () => void;
  onTogglePause: () => void;
  onToggleSpeed: () => void;
  onRestart: () => void;
}

function formatClock(ticks: number): string {
  const totalSec = Math.max(0, Math.ceil(ticks / 60));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function tagClass(tag: WavePreviewTag): string {
  switch (tag) {
    case 'SWARM':
      return styles.tagSwarm ?? '';
    case 'ARMORED':
      return styles.tagArmored ?? '';
    case 'SHIELD':
      return styles.tagShield ?? '';
    case 'CLOAK':
      return styles.tagCloak ?? '';
    case 'BRUTE':
      return styles.tagBrute ?? '';
    case 'MINI-BOSS':
      return styles.tagMiniBoss ?? '';
    case 'BOSS':
      return styles.tagBoss ?? '';
  }
}

export function Hud({
  tick,
  status,
  currentWave,
  maxWaves,
  waveTimerTicks,
  ecoTimerTicks,
  titheCooldownTicks,
  cash,
  eco,
  vex,
  maxVex,
  hp,
  maxHp,
  canTithe,
  canEarlyCall,
  earlyCallBonusCash,
  paused,
  speed,
  hoveredTile,
  onTriggerTithe,
  onCallWaveEarly,
  onTogglePause,
  onToggleSpeed,
  onRestart,
}: HudProps) {
  const isBuildable =
    hoveredTile !== null &&
    (hoveredTile.tileType === 'BUILD' || hoveredTile.tileType === 'CONDUIT');

  const dotClass =
    hoveredTile === null
      ? styles.statusDot
      : isBuildable
        ? `${styles.statusDot} ${styles.dotValid}`
        : `${styles.statusDot} ${styles.dotInvalid}`;

  const ecoProgressPct =
    ((ECO_INTERVAL_TICKS - ecoTimerTicks) / ECO_INTERVAL_TICKS) * 100;
  const vexProgressPct = Math.max(0, Math.min(100, (vex / maxVex) * 100));
  const titheCooldownPct =
    (titheCooldownTicks / TITHE_COOLDOWN_TICKS) * 100;

  // Show active (or W1 in PREP) + next 2 upcoming waves
  const startForecastWave = status === 'PREP' ? 1 : Math.max(1, currentWave);
  const forecastWaves: number[] = [];
  for (let w = startForecastWave; w <= Math.min(maxWaves, startForecastWave + 2); w += 1) {
    forecastWaves.push(w);
  }

  return (
    <div className={styles.overlay}>
      <header className={styles.topHud}>
        <div className={styles.topRow}>
          <div className={styles.brandCluster}>
            <span className={styles.accentStrip} aria-hidden="true" />
            <h1 className={styles.title}>VEXED</h1>
            <span className={styles.divider} aria-hidden="true" />
            <div className={styles.waveReadout}>
              {status === 'PREP' ? (
                <>
                  <span className={`${styles.waveLabel} ${styles.prepLabel}`}>
                    PREP
                  </span>
                  <span className={styles.waveTimer}>
                    {formatClock(waveTimerTicks)}
                  </span>
                </>
              ) : (
                <>
                  <span className={styles.waveLabel}>
                    WAVE {currentWave}/{maxWaves}
                  </span>
                  {currentWave < maxWaves && status === 'PLAYING' ? (
                    <span className={styles.waveTimer}>
                      {formatClock(waveTimerTicks)}
                    </span>
                  ) : null}
                </>
              )}
              <span className={styles.tickSmall}>T{tick}</span>
            </div>
          </div>

          <div className={styles.economyCluster} aria-label="Economy status">
            <div className={styles.statPill}>
              <div className={styles.statHeader}>
                <span className={styles.statLabel}>CASH</span>
                <span className={`${styles.statValue} ${styles.gold}`}>{cash}</span>
              </div>
            </div>

            <div className={styles.statPill}>
              <div className={styles.statHeader}>
                <span className={styles.statLabel}>ECO</span>
                <span className={`${styles.statValue} ${styles.gold}`}>+{eco}</span>
              </div>
              <div className={styles.progressTrack} aria-label="Eco 6s cycle">
                <div
                  className={styles.progressFillEco}
                  style={{ width: `${Math.max(0, Math.min(100, ecoProgressPct))}%` }}
                />
              </div>
            </div>

            <div className={styles.statPill}>
              <div className={styles.statHeader}>
                <span className={styles.statLabel}>VEX</span>
                <span className={`${styles.statValue} ${styles.vex}`}>
                  {Math.floor(vex)}
                  <span className={styles.statSub}>/{maxVex}</span>
                </span>
              </div>
              <div className={styles.progressTrack} aria-label="Vex meter">
                <div
                  className={styles.progressFillVex}
                  style={{ width: `${vexProgressPct}%` }}
                />
              </div>
            </div>

            <div className={styles.statPill}>
              <div className={styles.statHeader}>
                <span className={styles.statLabel}>HP</span>
                <span className={`${styles.statValue} ${styles.hp}`}>
                  {hp}
                  <span className={styles.statSub}>/{maxHp}</span>
                </span>
              </div>
            </div>
          </div>

          <div className={styles.controlsCluster}>
            <button
              type="button"
              className={`${styles.btn} ${canTithe ? styles.btnTitheReady : ''}`}
              disabled={!canTithe}
              onClick={onTriggerTithe}
              title="Spend 60 Cash for +12 Eco and spawn 3 Tithe Wisps"
            >
              {titheCooldownTicks > 0 ? (
                <span
                  className={styles.cooldownFill}
                  style={{ width: `${titheCooldownPct}%` }}
                  aria-hidden="true"
                />
              ) : null}
              <span className={styles.btnContent}>
                <span>
                  {titheCooldownTicks > 0
                    ? `TITHE ${(titheCooldownTicks / 60).toFixed(1)}s`
                    : 'SOUL TITHE'}
                </span>
                <span className={styles.keyHint}>T</span>
              </span>
            </button>

            <button
              type="button"
              className={`${styles.btn} ${canEarlyCall ? styles.btnEarlyReady : ''}`}
              disabled={!canEarlyCall}
              onClick={onCallWaveEarly}
              title="Start next wave early once current wave spawns finish"
            >
              <span className={styles.btnContent}>
                <span>{status === 'PREP' ? 'START WAVE' : 'EARLY CALL'}</span>
                {status === 'PLAYING' && canEarlyCall ? (
                  <span className={styles.btnSubBonus}>+{earlyCallBonusCash}C</span>
                ) : null}
                <span className={styles.keyHint}>N</span>
              </span>
            </button>

            <button
              type="button"
              className={`${styles.btn} ${paused ? styles.btnPaused : styles.btnLive}`}
              onClick={onTogglePause}
              aria-pressed={paused}
            >
              <span className={styles.btnContent}>
                <span>{paused ? 'PLAY' : 'PAUSE'}</span>
                <span className={styles.keyHint}>SPACE</span>
              </span>
            </button>

            <button
              type="button"
              className={`${styles.btn} ${speed === 2 ? styles.btnBoost : ''}`}
              onClick={onToggleSpeed}
              aria-label={`Simulation speed ${speed}x`}
            >
              <span className={styles.btnContent}>{speed}×</span>
            </button>
          </div>
        </div>

        <div className={styles.waveForecastRow} aria-label="Wave forecast">
          {forecastWaves.map((wNum) => {
            const def = getWaveDefinition(wNum);
            if (!def) return null;
            const isActive = status === 'PLAYING' && wNum === currentWave;
            return (
              <div
                key={wNum}
                className={`${styles.forecastCard} ${isActive ? styles.forecastActive : ''}`}
              >
                <span className={styles.forecastWave}>
                  {isActive ? `NOW W${wNum}` : `W${wNum}`}
                </span>
                <div className={styles.tagList}>
                  {def.previewTags.map((tag) => (
                    <span key={tag} className={`${styles.tag} ${tagClass(tag)}`}>
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </header>

      {status === 'VICTORY' || status === 'DEFEAT' ? (
        <div className={styles.bannerBackdrop} role="dialog" aria-modal="true">
          <div
            className={`${styles.bannerCard} ${
              status === 'VICTORY' ? styles.bannerVictory : styles.bannerDefeat
            }`}
          >
            <h2
              className={`${styles.bannerTitle} ${
                status === 'VICTORY'
                  ? styles.bannerVictoryTitle
                  : styles.bannerDefeatTitle
              }`}
            >
              {status === 'VICTORY'
                ? 'SANCTUM HELD — VICTORY'
                : 'SANCTUM BREACHED — DEFEAT'}
            </h2>
            <div className={styles.bannerStats}>
              <span>
                WAVE {currentWave}/{maxWaves}
              </span>
              <span>HP {hp}/{maxHp}</span>
              <span>ECO +{eco}</span>
              <span>TICK {tick}</span>
            </div>
            <button type="button" className={styles.restartBtn} onClick={onRestart}>
              RESTART MATCH
            </button>
          </div>
        </div>
      ) : null}

      <footer className={styles.bottomBar}>
        <div className={styles.bottomBadges}>
          <div className={styles.debugBadge} aria-live="polite">
            <span className={dotClass} aria-hidden="true" />
            {hoveredTile ? (
              <span>
                TILE ({hoveredTile.x}, {hoveredTile.y}) · {hoveredTile.tileType}
              </span>
            ) : (
              <span className={styles.muted}>TILE (—, —) · HOVER ARENA</span>
            )}
          </div>
          <div className={styles.hintBadge}>
            1–6 BUILD · Q/W/E POWERS · RMB/ESC CANCEL
          </div>
        </div>
      </footer>
    </div>
  );
}
