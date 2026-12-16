import type { CSSProperties } from 'react';
import type { PowerTargetMode } from '../render/BoardRenderer';
import {
  VEX_POWER_DEFINITIONS,
  VEX_POWER_ORDER,
  type VexPowerId,
} from '../sim/data/powers';
import type { BoardStatus } from '../sim/state/types';
import styles from './VexPowerBar.module.css';

export interface VexPowerBarProps {
  status: BoardStatus;
  vex: number;
  vexedCount: number;
  powerCooldowns: Record<VexPowerId, number>;
  hasEligibleOverVexTower: boolean;
  activePowerMode: PowerTargetMode;
  onTriggerPower: (power: VexPowerId) => void;
}

export function VexPowerBar({
  status,
  vex,
  vexedCount,
  powerCooldowns,
  hasEligibleOverVexTower,
  activePowerMode,
  onTriggerPower,
}: VexPowerBarProps) {
  return (
    <section className={styles.bar} aria-label="Vex tactical powers">
      {VEX_POWER_ORDER.map((id) => {
        const def = VEX_POWER_DEFINITIONS[id];
        const cdTicks = powerCooldowns[id] ?? 0;
        const cdPct = (cdTicks / def.cooldownTicks) * 100;
        const hasVex = vex >= def.cost;
        const isPlaying = status === 'PLAYING';

        const extraReady =
          id === 'OVER_VEX'
            ? hasEligibleOverVexTower
            : id === 'CATACLYSM'
              ? vexedCount > 0
              : true;

        const enabled = isPlaying && hasVex && cdTicks === 0 && extraReady;
        const isTargetActive = activePowerMode === id;

        return (
          <button
            key={id}
            type="button"
            className={`${styles.btn} ${isTargetActive ? styles.btnActive : ''}`}
            style={{ '--p-accent': def.accentHex } as CSSProperties}
            disabled={!enabled && !isTargetActive}
            onClick={() => onTriggerPower(id)}
            aria-pressed={isTargetActive}
            title={`${def.name} (${def.cost} Vex) — ${def.description}`}
          >
            <span className={styles.accentStrip} aria-hidden="true" />
            {cdTicks > 0 ? (
              <span
                className={styles.cooldownMask}
                style={{ width: `${cdPct}%` }}
                aria-hidden="true"
              />
            ) : null}

            <div className={styles.content}>
              <div className={styles.topRow}>
                <span className={styles.hotkey}>{def.hotkey}</span>
                <span className={styles.cost}>{def.cost} VEX</span>
              </div>
              <span className={styles.name}>{def.name}</span>
              <span
                className={`${styles.meta} ${
                  id === 'CATACLYSM' && vexedCount > 0 ? styles.metaVexed : ''
                }`}
              >
                {cdTicks > 0
                  ? `CD ${(cdTicks / 60).toFixed(1)}s`
                  : id === 'CATACLYSM'
                    ? `${vexedCount} VEXED`
                    : isTargetActive
                      ? 'SELECT TARGET'
                      : 'READY'}
              </span>
            </div>
          </button>
        );
      })}
    </section>
  );
}
