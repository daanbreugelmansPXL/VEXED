import type { ChemistryKind } from '../sim/data/chemistry';
import { TOWER_DEFINITIONS } from '../sim/data/towers';
import type { TargetingMode, TowerEntity } from '../sim/state/types';
import { getSellRefund } from '../sim/systems/towers';
import styles from './TowerInspector.module.css';

export interface InspectorChemistryLink {
  kind: ChemistryKind;
  name: string;
  accentHex: string;
  active: boolean;
  hasConduit: boolean;
}

export interface TowerInspectorProps {
  tower: TowerEntity;
  chemistryLinks: InspectorChemistryLink[];
  onSetTargeting: (towerId: string, targeting: TargetingMode) => void;
  onSell: (towerId: string) => void;
  onClose: () => void;
}

const TARGETING_MODES: readonly TargetingMode[] = [
  'FIRST',
  'STRONG',
  'CLOSE',
  'LAST',
];

export function TowerInspector({
  tower,
  chemistryLinks,
  onSetTargeting,
  onSell,
  onClose,
}: TowerInspectorProps) {
  const def = TOWER_DEFINITIONS[tower.type];
  const refund = getSellRefund(tower);

  return (
    <aside className={styles.panel} aria-label="Tower inspector">
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <h2 className={styles.name}>{def.name}</h2>
          <div className={styles.badges}>
            <span
              className={styles.tagBadge}
              style={{ color: def.accentHex }}
            >
              {def.tag}
            </span>
            {tower.onConduit ? (
              <span className={styles.conduitBadge}>CONDUIT</span>
            ) : null}
          </div>
        </div>
        <button
          type="button"
          className={styles.closeBtn}
          onClick={onClose}
          aria-label="Close inspector"
        >
          ×
        </button>
      </div>

      {tower.disabledTicks > 0 ? (
        <div className={styles.disabledBadge}>
          DISABLED {(tower.disabledTicks / 60).toFixed(1)}s
        </div>
      ) : null}

      {tower.overVexTicks > 0 ? (
        <div className={styles.overVexBadge}>
          OVER-VEXED {(tower.overVexTicks / 60).toFixed(1)}s (+120% SPD · CRIT)
        </div>
      ) : null}

      {tower.overheatTicks > 0 ? (
        <div className={styles.overheatBadge}>
          OVERHEATED {(tower.overheatTicks / 60).toFixed(1)}s
        </div>
      ) : null}

      <div className={styles.statsGrid}>
        <div className={styles.statCell}>
          <span className={styles.statLabel}>DMG</span>
          <span className={styles.statValue}>{def.damage}</span>
        </div>
        <div className={styles.statCell}>
          <span className={styles.statLabel}>RATE</span>
          <span className={styles.statValue}>{def.fireRate}/s</span>
        </div>
        <div className={styles.statCell}>
          <span className={styles.statLabel}>RANGE</span>
          <span className={styles.statValue}>{def.range}</span>
        </div>
      </div>

      <div className={styles.combatRow}>
        <div className={styles.statCell}>
          <span className={styles.statLabel}>KILLS</span>
          <span className={styles.statValue}>{tower.kills}</span>
        </div>
        <div className={styles.statCell}>
          <span className={styles.statLabel}>TOTAL DMG</span>
          <span className={styles.statValue}>
            {Math.round(tower.totalDamageDealt)}
          </span>
        </div>
      </div>

      {chemistryLinks.length > 0 ? (
        <div>
          <div className={styles.sectionLabel}>CHEMISTRY</div>
          <div className={styles.chemList}>
            {chemistryLinks.map((link) => (
              <div
                key={link.kind}
                className={`${styles.chemItem} ${
                  !link.active ? styles.chemInactive : ''
                }`}
                style={{ borderColor: link.active ? link.accentHex : undefined }}
              >
                <span style={{ color: link.accentHex }}>
                  {link.name.toUpperCase()} {link.active ? '✓' : '—'}
                </span>
                {link.hasConduit ? (
                  <span className={styles.chemConduitTag}>+15% CONDUIT</span>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div>
        <div className={styles.sectionLabel}>TARGETING</div>
        <div className={styles.targetingGrid}>
          {TARGETING_MODES.map((mode) => (
            <button
              key={mode}
              type="button"
              className={`${styles.targetBtn} ${
                tower.targeting === mode ? styles.targetBtnActive : ''
              }`}
              onClick={() => onSetTargeting(tower.id, mode)}
              aria-pressed={tower.targeting === mode}
            >
              {mode}
            </button>
          ))}
        </div>
      </div>

      <button
        type="button"
        className={styles.sellBtn}
        onClick={() => onSell(tower.id)}
      >
        <span>SELL (+{refund}C)</span>
        <span className={styles.keyHint}>DEL</span>
      </button>
    </aside>
  );
}
