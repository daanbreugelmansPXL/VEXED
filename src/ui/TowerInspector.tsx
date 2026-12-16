import type { LanguageCode } from '../profile/storage';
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
import { getStrings } from './i18n';
import {
  ASPECT_COLORS,
  AspectIcon,
  IconSell,
  IconTargetClose,
  IconTargetFirst,
  IconTargetLast,
  IconTargetStrong,
  TowerEmblem,
} from './icons';
import styles from './TowerInspector.module.css';

export interface InspectorChemistryLink {
  kind: ChemistryKind;
  name: string;
  accentHex: string;
  active: boolean;
  hasConduit: boolean;
}

export interface TowerInspectorProps {
  lang: LanguageCode;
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

const TARGETING_OPTIONS: ReadonlyArray<{
  mode: TargetingMode;
  label: string;
}> = [
  { mode: 'FIRST', label: 'First' },
  { mode: 'STRONG', label: 'Strong' },
  { mode: 'CLOSE', label: 'Close' },
  { mode: 'LAST', label: 'Last' },
];

function renderTargetIcon(mode: TargetingMode) {
  switch (mode) {
    case 'FIRST':
      return <IconTargetFirst size={14} />;
    case 'STRONG':
      return <IconTargetStrong size={14} />;
    case 'CLOSE':
      return <IconTargetClose size={14} />;
    case 'LAST':
      return <IconTargetLast size={14} />;
  }
}

export function TowerInspector({
  lang,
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
  const s = getStrings(lang);
  const def = TOWER_DEFINITIONS[tower.type];
  const tree = TOWER_UPGRADE_TREES[tower.type];
  const refund = getSellRefund(tower);
  const aspectColor = ASPECT_COLORS[def.aspect];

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
    <aside
      className={styles.panel}
      style={{ borderColor: aspectColor }}
      aria-label="Tower inspector"
    >
      <div className={styles.header}>
        <div className={styles.titleRow}>
          <TowerEmblem type={tower.type} size={28} />
          <div>
            <h2 className={styles.name}>{def.name}</h2>
            <div className={styles.badges}>
              <AspectIcon aspect={def.aspect} size={12} />
              {tower.onConduit ? (
                <span className={styles.conduitBadge}>CONDUIT</span>
              ) : null}
              {tower.evolved ? (
                <span className={styles.evoActiveBadge}>{s.evolved}</span>
              ) : null}
            </div>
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
        <div className={styles.statusWarn}>
          DISABLED {(tower.disabledTicks / 60).toFixed(1)}s
        </div>
      ) : tower.overheatTicks > 0 ? (
        <div className={styles.statusWarn}>
          OVERHEAT {(tower.overheatTicks / 60).toFixed(1)}s
        </div>
      ) : tower.overVexTicks > 0 ? (
        <div className={styles.statusVex}>
          OVER-VEX {(tower.overVexTicks / 60).toFixed(1)}s
        </div>
      ) : null}

      <div className={styles.statsRow}>
        <div className={styles.statCell}>
          <span className={styles.statLabel}>{s.dmg}</span>
          <span className={styles.statVal}>{def.damage}</span>
        </div>
        <div className={styles.statCell}>
          <span className={styles.statLabel}>{s.rate}</span>
          <span className={styles.statVal}>{effectiveFireRate.toFixed(1)}</span>
        </div>
        <div className={styles.statCell}>
          <span className={styles.statLabel}>{s.range}</span>
          <span className={styles.statVal}>{effectiveRange.toFixed(1)}</span>
        </div>
        <div className={styles.statCell}>
          <span className={styles.statLabel}>{s.kills}</span>
          <span className={styles.statVal}>{tower.kills}</span>
        </div>
      </div>

      <div className={styles.upgradeStack}>
        <div className={styles.upgradeRow} title={nextA?.description}>
          <div className={styles.upHead}>
            <span className={styles.pathTag}>A</span>
            <div className={styles.pips}>
              <span className={`${styles.pip} ${tower.pathA >= 1 ? styles.pipA : ''}`} />
              <span className={`${styles.pip} ${tower.pathA >= 2 ? styles.pipA : ''}`} />
            </div>
            <span className={styles.upName}>
              {nextA && !lockedA ? nextA.name : lockedA ? s.locked : s.maxed}
            </span>
          </div>
          {nextA && !lockedA ? (
            <button
              type="button"
              className={styles.upBtn}
              disabled={!canAffordA}
              onClick={() => onUpgrade(tower.id, 'A')}
              title={nextA.description}
            >
              {nextA.cost}C
            </button>
          ) : null}
        </div>

        <div className={styles.upgradeRow} title={nextB?.description}>
          <div className={styles.upHead}>
            <span className={styles.pathTag}>B</span>
            <div className={styles.pips}>
              <span className={`${styles.pip} ${tower.pathB >= 1 ? styles.pipB : ''}`} />
              <span className={`${styles.pip} ${tower.pathB >= 2 ? styles.pipB : ''}`} />
            </div>
            <span className={styles.upName}>
              {nextB && !lockedB ? nextB.name : lockedB ? s.locked : s.maxed}
            </span>
          </div>
          {nextB && !lockedB ? (
            <button
              type="button"
              className={styles.upBtn}
              disabled={!canAffordB}
              onClick={() => onUpgrade(tower.id, 'B')}
              title={nextB.description}
            >
              {nextB.cost}C
            </button>
          ) : null}
        </div>
      </div>

      <div className={styles.evoBox} title={tree.evoDescription}>
        <div className={styles.evoHead}>
          <span className={styles.evoName}>{tree.evoName}</span>
          <span className={styles.evoProg}>
            {Math.min(tree.evoTarget, Math.floor(tower.evoProgress))}/{tree.evoTarget}
          </span>
        </div>
        <div className={styles.evoTrack}>
          <div className={styles.evoFill} style={{ width: `${evoRatio * 100}%` }} />
        </div>
        {!tower.evolved ? (
          <button
            type="button"
            className={styles.evoBtn}
            disabled={!canEvolve}
            onClick={() => onEvolve(tower.id)}
            title={tree.evoDescription}
          >
            {s.evolve} · {EVO_COST}C
          </button>
        ) : null}
      </div>

      {chemistryLinks.length > 0 ? (
        <div className={styles.chemRow}>
          {chemistryLinks.map((link) => (
            <span
              key={link.kind}
              className={styles.chemChip}
              style={{
                borderColor: link.active ? link.accentHex : 'rgba(200,208,224,0.2)',
                color: link.active ? link.accentHex : '#6b748e',
              }}
              title={`${link.name}${link.hasConduit ? ' (+15% Conduit)' : ''}`}
            >
              {link.name}
            </span>
          ))}
        </div>
      ) : null}

      <div className={styles.bottomActions}>
        <div className={styles.targetRow} role="group" aria-label={s.targeting}>
          {TARGETING_OPTIONS.map(({ mode, label }) => (
            <button
              key={mode}
              type="button"
              className={`${styles.targetBtn} ${
                tower.targeting === mode ? styles.targetActive : ''
              }`}
              onClick={() => onSetTargeting(tower.id, mode)}
              aria-pressed={tower.targeting === mode}
              title={label}
            >
              {renderTargetIcon(mode)}
            </button>
          ))}
        </div>

        <button
          type="button"
          className={styles.sellBtn}
          onClick={() => onSell(tower.id)}
          title={`${s.sell} (+${refund}C) [Del]`}
        >
          <IconSell size={14} />
          <span>+{refund}</span>
        </button>
      </div>
    </aside>
  );
}
