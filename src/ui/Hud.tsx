import type { HoveredTile } from '../render/BoardRenderer';
import type { SimSpeed } from '../sim/state/types';
import styles from './Hud.module.css';

export interface HudProps {
  tick: number;
  cash: number;
  eco: number;
  vex: number;
  hp: number;
  paused: boolean;
  speed: SimSpeed;
  hoveredTile: HoveredTile | null;
  onTogglePause: () => void;
  onToggleSpeed: () => void;
}

export function Hud({
  tick,
  cash,
  eco,
  vex,
  hp,
  paused,
  speed,
  hoveredTile,
  onTogglePause,
  onToggleSpeed,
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

  return (
    <div className={styles.overlay}>
      <header className={styles.topBar}>
        <div className={styles.brandCluster}>
          <span className={styles.accentStrip} aria-hidden="true" />
          <h1 className={styles.title}>VEXED</h1>
          <span className={styles.divider} aria-hidden="true" />
          <div className={styles.tickReadout}>
            <span className={styles.tickLabel}>TICK</span>
            <span className={styles.tickValue}>{tick}</span>
          </div>
        </div>

        <div className={styles.economyCluster} aria-label="Economy status">
          <div className={styles.statPill}>
            <span className={styles.statLabel}>CASH</span>
            <span className={`${styles.statValue} ${styles.gold}`}>{cash}</span>
          </div>
          <div className={styles.statPill}>
            <span className={styles.statLabel}>ECO</span>
            <span className={`${styles.statValue} ${styles.gold}`}>{eco}</span>
          </div>
          <div className={styles.statPill}>
            <span className={styles.statLabel}>VEX</span>
            <span className={`${styles.statValue} ${styles.vex}`}>{vex}</span>
          </div>
          <div className={styles.statPill}>
            <span className={styles.statLabel}>HP</span>
            <span className={`${styles.statValue} ${styles.hp}`}>{hp}</span>
          </div>
        </div>

        <div className={styles.controlsCluster}>
          <button
            type="button"
            className={`${styles.btn} ${paused ? styles.btnPaused : styles.btnLive}`}
            onClick={onTogglePause}
            aria-pressed={paused}
          >
            <span>{paused ? 'PLAY' : 'PAUSE'}</span>
            <span className={styles.keyHint}>SPACE</span>
          </button>

          <button
            type="button"
            className={`${styles.btn} ${speed === 2 ? styles.btnBoost : ''}`}
            onClick={onToggleSpeed}
            aria-label={`Simulation speed ${speed}x`}
          >
            <span>{speed}×</span>
          </button>
        </div>
      </header>

      <footer className={styles.bottomBar}>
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
      </footer>
    </div>
  );
}
