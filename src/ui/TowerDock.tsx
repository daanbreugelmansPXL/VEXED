import type { CSSProperties } from 'react';
import { TOWER_DEFINITIONS, type TowerTypeId } from '../sim/data/towers';
import { ASPECT_COLORS, AspectIcon, TowerEmblem } from './icons';
import styles from './TowerDock.module.css';

export interface TowerDockProps {
  deck: readonly TowerTypeId[];
  cash: number;
  selectedBuildType: TowerTypeId | null;
  onSelectBuildType: (type: TowerTypeId | null) => void;
}

export function TowerDock({
  deck,
  cash,
  selectedBuildType,
  onSelectBuildType,
}: TowerDockProps) {
  return (
    <nav className={styles.dock} aria-label="Active Tower Deck">
      {deck.map((type, index) => {
        const def = TOWER_DEFINITIONS[type];
        const affordable = cash >= def.cost;
        const isSelected = selectedBuildType === type;
        const aspectColor = ASPECT_COLORS[def.aspect];

        return (
          <button
            key={type}
            type="button"
            className={`${styles.card} ${isSelected ? styles.cardSelected : ''} ${
              !affordable ? styles.cardUnaffordable : ''
            }`}
            style={{ '--accent': aspectColor } as CSSProperties}
            onClick={() => onSelectBuildType(isSelected ? null : type)}
            aria-pressed={isSelected}
            title={`${def.name} (${def.aspect} · ${def.tag}) — ${def.cost}C`}
          >
            <div className={styles.cardTop}>
              <span className={styles.hotkey}>{index + 1}</span>
              <AspectIcon aspect={def.aspect} size={13} />
            </div>

            <div className={styles.emblemBox}>
              <TowerEmblem type={type} size={38} />
            </div>

            <span className={styles.name}>{def.name}</span>
            <span className={`${styles.cost} ${!affordable ? styles.costShort : ''}`}>
              {def.cost}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
