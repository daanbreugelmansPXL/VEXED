import type { CSSProperties } from 'react';
import type { PowerTargetMode } from '../render/BoardRenderer';
import {
  VEX_POWER_DEFINITIONS,
  VEX_POWER_ORDER,
  type VexPowerId,
} from '../sim/data/powers';
import type { BoardStatus } from '../sim/state/types';
import {
  TITHE_COOLDOWN_TICKS,
  TITHE_COST,
} from '../sim/systems/economy';
import {
  IconCataclysm,
  IconOverVex,
  IconRiftShackle,
  IconTithe,
} from './icons';
import styles from './VexPowerBar.module.css';

export interface VexPowerBarProps {
  status: BoardStatus;
  vex: number;
  vexedCount: number;
  powerCooldowns: Record<VexPowerId, number>;
  hasEligibleOverVexTower: boolean;
  activePowerMode: PowerTargetMode;
  canTithe: boolean;
  titheCooldownTicks: number;
  onTriggerPower: (power: VexPowerId) => void;
  onTriggerTithe: () => void;
}

function renderPowerIcon(id: VexPowerId) {
  switch (id) {
    case 'OVER_VEX':
      return <IconOverVex size={20} />;
    case 'RIFT_SHACKLE':
      return <IconRiftShackle size={20} />;
    case 'CATACLYSM':
      return <IconCataclysm size={20} />;
  }
}

export function VexPowerBar({
  status,
  vex,
  vexedCount,
  powerCooldowns,
  hasEligibleOverVexTower,
  activePowerMode,
  canTithe,
  titheCooldownTicks,
  onTriggerPower,
  onTriggerTithe,
}: VexPowerBarProps) {
  const titheCdDeg = Math.round(
    (titheCooldownTicks / TITHE_COOLDOWN_TICKS) * 360,
  );

  return (
    <section className={styles.bar} aria-label="Vex Orbs and Soul Tithe">
      {VEX_POWER_ORDER.map((id) => {
        const def = VEX_POWER_DEFINITIONS[id];
        const cdTicks = powerCooldowns[id] ?? 0;
        const cdDeg = Math.round((cdTicks / def.cooldownTicks) * 360);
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
            className={`${styles.orbBtn} ${isTargetActive ? styles.orbActive : ''}`}
            style={
              {
                '--orb-accent': def.accentHex,
                '--cd-deg': `${cdDeg}deg`,
              } as CSSProperties
            }
            disabled={!enabled && !isTargetActive}
            onClick={() => onTriggerPower(id)}
            aria-pressed={isTargetActive}
            title={`${def.name} [${def.hotkey}] (${def.cost} VEX) — ${def.description}`}
          >
            {cdTicks > 0 ? <span className={styles.cdSweep} aria-hidden="true" /> : null}
            <span className={styles.hotkeyBadge}>{def.hotkey}</span>
            <span className={styles.orbIcon}>{renderPowerIcon(id)}</span>
            <span className={styles.orbCost}>{def.cost}</span>
            {id === 'CATACLYSM' && vexedCount > 0 ? (
              <span className={styles.vexCountPip}>{vexedCount}</span>
            ) : null}
          </button>
        );
      })}

      <div className={styles.sep} aria-hidden="true" />

      <button
        type="button"
        className={`${styles.orbBtn} ${styles.titheOrb}`}
        style={
          {
            '--orb-accent': '#E0A96D',
            '--cd-deg': `${titheCdDeg}deg`,
          } as CSSProperties
        }
        disabled={!canTithe}
        onClick={onTriggerTithe}
        title={`Soul Tithe [T] (-${TITHE_COST} Cash -> +12 Eco + 3 Wisps)`}
        aria-label="Soul Tithe"
      >
        {titheCooldownTicks > 0 ? (
          <span className={styles.cdSweep} aria-hidden="true" />
        ) : null}
        <span className={styles.hotkeyBadge}>T</span>
        <span className={styles.orbIcon}>
          <IconTithe size={19} />
        </span>
        <span className={styles.orbCost}>{TITHE_COST}C</span>
      </button>
    </section>
  );
}
