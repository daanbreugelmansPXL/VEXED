import type { ChemistryKind } from '../sim/data/chemistry';
import { TOWER_DEFINITIONS } from '../sim/data/towers';
import {
  EVO_COST,
  TOWER_UPGRADE_TREES,
  type UpgradePath,
} from '../sim/data/upgrades';
import type { TargetingMode, TowerEntity } from '../sim/state/types';
import { getSellRefund } from '../sim/systems/towers';
import {
  getNextUpgradeTierDef,
  isPathLockedByCrosspath,
} from '../sim/systems/upgrades';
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
  cash: number;
  effectiveFireRate: number;
  effectiveRange: number;
  chemistryLinks: InspectorChemistryLink[];
  onUpgrade: (towerId: string, path: UpgradePath) => void;
  onEvolve: (towerId: string) => void;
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
  cash,
  effectiveFireRate,
  effectiveRange,
  chemistryLinks,
  onUpgrade,
  onEvolve,
  onSetTargeting,
  onSell,
  onClose,
}: TowerInspectorProps) {
  const def = TOWER_DEFINITIONS[tower.type];
  const tree = TOWER_UPGRADE_TREES[tower.type];
  const refund = getSellRefund(tower);

  const nextA = getNextUpgradeTierDef(tower, 'A');
  const nextB = getNextUpgradeTierDef(tower, 'B');
  const lockedA = isPathLockedByCrosspath(tower, 'A');
  const lockedB = isPathLockedByCrosspath(tower, 'B');

  const canAffordA = nextA !== null && !lockedA && cash >= nextA.cost;
  const canAffordB = nextB !== null && !lockedB && cash >= nextB.cost;

  const evoRatio = Math.max(
    0,
    Math.min(1, tower.evoProgress / Math.max(1, tree.evoTarget)),
  );
  const evoChallengeDone = tower.evoProgress >= tree.evoTarget;
  const canEvolve = !tower.evolved && evoChallengeDone && cash >= EVO_COST;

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
            {tower.evolved ? (
              <span className={styles.evoActiveBadge}>EVOLVED</span>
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
          <span className={styles.statValue}>
            {effectiveFireRate.toFixed(2)}/s
          </span>
        </div>
        <div className={styles.statCell}>
          <span className={styles.statLabel}>RANGE</span>
          <span className={styles.statValue}>{effectiveRange.toFixed(1)}</span>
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

      <div className={styles.upgradePaths}>
        <div className={styles.upgradeCard}>
          <div className={styles.upgradeTop}>
            <span className={styles.pathLabel}>PATH A ({tower.pathA}/2)</span>
            <div className={styles.pips}>
              <span
                className={`${styles.pip} ${
                  tower.pathA >= 1 ? styles.pipActiveA : ''
                }`}
              />
              <span
                className={`${styles.pip} ${
                  tower.pathA >= 2 ? styles.pipActiveA : ''
                }`}
              />
            </div>
          </div>
          {nextA && !lockedA ? (
            <>
              <div className={styles.upgradeName}>
                T{tower.pathA + 1}: {nextA.name}
              </div>
              <div className={styles.upgradeDesc}>{nextA.description}</div>
              <button
                type="button"
                className={styles.upgradeBtn}
                disabled={!canAffordA}
                onClick={() => onUpgrade(tower.id, 'A')}
              >
                <span>UPGRADE A{tower.pathA + 1}</span>
                <span className={styles.upgradeCost}>{nextA.cost}C</span>
              </button>
            </>
          ) : (
            <div className={styles.upgradeDesc}>
              {lockedA ? 'LOCKED (2-1 CROSSPATH)' : 'PATH A MAXED'}
            </div>
          )}
        </div>

        <div className={styles.upgradeCard}>
          <div className={styles.upgradeTop}>
            <span className={styles.pathLabel}>PATH B ({tower.pathB}/2)</span>
            <div className={styles.pips}>
              <span
                className={`${styles.pip} ${
                  tower.pathB >= 1 ? styles.pipActiveB : ''
                }`}
              />
              <span
                className={`${styles.pip} ${
                  tower.pathB >= 2 ? styles.pipActiveB : ''
                }`}
              />
            </div>
          </div>
          {nextB && !lockedB ? (
            <>
              <div className={styles.upgradeName}>
                T{tower.pathB + 1}: {nextB.name}
              </div>
              <div className={styles.upgradeDesc}>{nextB.description}</div>
              <button
                type="button"
                className={styles.upgradeBtn}
                disabled={!canAffordB}
                onClick={() => onUpgrade(tower.id, 'B')}
              >
                <span>UPGRADE B{tower.pathB + 1}</span>
                <span className={styles.upgradeCost}>{nextB.cost}C</span>
              </button>
            </>
          ) : (
            <div className={styles.upgradeDesc}>
              {lockedB ? 'LOCKED (2-1 CROSSPATH)' : 'PATH B MAXED'}
            </div>
          )}
        </div>
      </div>

      <div className={styles.evoCard}>
        <div className={styles.evoHeader}>
          <span className={styles.evoTitle}>EVO: {tree.evoName}</span>
          <span className={styles.evoProgressText}>
            {Math.min(tree.evoTarget, Math.floor(tower.evoProgress))}/
            {tree.evoTarget} {tree.evoProgressLabel}
          </span>
        </div>
        <div className={styles.evoTrack}>
          <div
            className={styles.evoFill}
            style={{ width: `${evoRatio * 100}%` }}
          />
        </div>
        <div className={styles.upgradeDesc}>{tree.evoDescription}</div>
        {tower.evolved ? (
          <div className={styles.evoActiveBadge}>EVOLUTION ACTIVE ★</div>
        ) : (
          <button
            type="button"
            className={styles.evoBtn}
            disabled={!canEvolve}
            onClick={() => onEvolve(tower.id)}
          >
            {evoChallengeDone
              ? `EVOLVE (${EVO_COST}C)`
              : `CHALLENGE IN PROGRESS (${EVO_COST}C)`}
          </button>
        )}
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
