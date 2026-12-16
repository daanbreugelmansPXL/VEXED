import type { CSSProperties } from 'react';
import {
  TOWER_DEFINITIONS,
  TOWER_ORDER,
  type TowerTypeId,
} from '../sim/data/towers';
import styles from './TowerDock.module.css';

export interface TowerDockProps {
  cash: number;
  selectedBuildType: TowerTypeId | null;
  onSelectBuildType: (type: TowerTypeId | null) => void;
}

export function TowerDock({
  cash,
  selectedBuildType,
  onSelectBuildType,
}: TowerDockProps) {
  return (
    <nav className={styles.dock} aria-label="Tower build dock">
      {TOWER_ORDER.map((type, index) => {
        const def = TOWER_DEFINITIONS[type];
        const affordable = cash >= def.cost;
        const isSelected = selectedBuildType === type;

        return (
          <button
            key={type}
            type="button"
            className={`${styles.card} ${isSelected ? styles.cardSelected : ''} ${
              !affordable ? styles.cardUnaffordable : ''
            }`}
            style={{ '--accent': def.accentHex } as CSSProperties}
            onClick={() => onSelectBuildType(isSelected ? null : type)}
            aria-pressed={isSelected}
            title={`${def.name} (${def.tag}) — Cost ${def.cost} · Range ${def.range} · DMG ${def.damage}`}
          >
            <span className={styles.accentBar} aria-hidden="true" />
            <div className={styles.topLine}>
              <span className={styles.hotkey}>{index + 1}</span>
              <span className={styles.tag}>{def.tag}</span>
            </div>
            <span className={styles.name}>{def.name}</span>
            <span className={`${styles.cost} ${!affordable ? styles.costShort : ''}`}>
              {def.cost}C
            </span>
          </button>
        );
      })}
    </nav>
  );
}
