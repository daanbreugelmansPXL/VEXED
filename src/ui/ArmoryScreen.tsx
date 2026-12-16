import { useState, type CSSProperties } from 'react';
import {
  MAX_DECK_SLOTS,
  TOWER_UNLOCK_COSTS,
  type PlayerProfile,
} from '../profile/storage';
import {
  TOWER_DEFINITIONS,
  TOWER_ORDER,
  type TowerTypeId,
} from '../sim/data/towers';
import { getStrings } from './i18n';
import {
  ASPECT_COLORS,
  AspectIcon,
  IconBack,
  IconLock,
  IconSoulCoin,
  TowerEmblem,
} from './icons';
import { TowerPreviewCanvas } from './TowerPreviewCanvas';
import styles from './ArmoryScreen.module.css';

export interface ArmoryScreenProps {
  profile: PlayerProfile;
  onBack: () => void;
  onUnlockTower: (towerType: TowerTypeId) => void;
  onToggleDeck: (towerType: TowerTypeId) => void;
}

export function ArmoryScreen({
  profile,
  onBack,
  onUnlockTower,
  onToggleDeck,
}: ArmoryScreenProps) {
  const s = getStrings(profile.settings.language);
  const [selectedId, setSelectedId] = useState<TowerTypeId>(
    profile.deck[0] ?? 'CINDER_SPIRE',
  );

  const selectedDef = TOWER_DEFINITIONS[selectedId];
  const isUnlocked = profile.unlockedTowers.includes(selectedId);
  const isEquipped = profile.deck.includes(selectedId);
  const unlockCost = TOWER_UNLOCK_COSTS[selectedId];
  const canAfford = profile.souls >= unlockCost;
  const deckFull = profile.deck.length >= profile.deckSlotsUnlocked;

  const dmgPct = Math.min(100, (selectedDef.damage / 30) * 100);
  const ratePct = Math.min(100, (selectedDef.fireRate / 2.6) * 100);
  const rangePct = Math.min(100, (selectedDef.range / 4.5) * 100);

  return (
    <div className={styles.screen} role="main" aria-label="Armory">
      <div className={styles.scanlines} aria-hidden="true" />
      <div className={styles.panel}>
        <header className={styles.header}>
          <button type="button" className={styles.backBtn} onClick={onBack}>
            <IconBack size={16} />
            <span>{s.back}</span>
          </button>
          <h2 className={styles.title}>{s.armory}</h2>
          <div className={styles.soulsPill}>
            <IconSoulCoin size={16} />
            <span>{profile.souls}</span>
            <span className={styles.soulsTag}>{s.souls}</span>
          </div>
        </header>

        <section className={styles.deckBar} aria-label="Active 4-slot deck">
          <div className={styles.deckLabel}>
            {s.deckSlots} ({profile.deck.length}/{profile.deckSlotsUnlocked})
          </div>
          <div className={styles.slots}>
            {Array.from({ length: MAX_DECK_SLOTS }, (_, idx) => {
              const locked = idx >= profile.deckSlotsUnlocked;
              const tId = !locked ? profile.deck[idx] : undefined;
              const def = tId ? TOWER_DEFINITIONS[tId] : null;
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={locked || !def}
                  onClick={() => {
                    if (def) {
                      setSelectedId(def.id);
                      if (profile.deck.length > 1) {
                        onToggleDeck(def.id);
                      }
                    }
                  }}
                  className={`${styles.slotBtn} ${locked ? styles.slotLocked : ''} ${
                    def && selectedId === def.id ? styles.slotSelected : ''
                  }`}
                  style={
                    def
                      ? ({
                          '--slot-color': ASPECT_COLORS[def.aspect],
                        } as CSSProperties)
                      : undefined
                  }
                  title={def ? `${def.name} (${s.remove})` : undefined}
                >
                  <span className={styles.slotIndex}>{idx + 1}</span>
                  {locked ? (
                    <span className={styles.slotLockInfo}>
                      <IconLock size={13} />
                      <span>{idx === 2 ? s.unlockWave5 : s.unlockWave10}</span>
                    </span>
                  ) : def ? (
                    <>
                      <TowerEmblem type={def.id} size={26} />
                      <span className={styles.slotName}>{def.name}</span>
                    </>
                  ) : (
                    <span className={styles.slotEmpty}>EMPTY</span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        <div className={styles.workspace}>
          <section className={styles.cardsGrid} aria-label="Tower roster">
            {TOWER_ORDER.map((id) => {
              const def = TOWER_DEFINITIONS[id];
              const unlocked = profile.unlockedTowers.includes(id);
              const equipped = profile.deck.includes(id);
              const cost = TOWER_UNLOCK_COSTS[id];
              const selected = selectedId === id;
              const aspectColor = ASPECT_COLORS[def.aspect];

              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSelectedId(id)}
                  className={`${styles.towerCard} ${
                    selected ? styles.cardSelected : ''
                  } ${!unlocked ? styles.cardLocked : ''}`}
                  style={{ '--card-accent': aspectColor } as CSSProperties}
                >
                  <div className={styles.cardTop}>
                    <span className={styles.aspectChip}>
                      <AspectIcon aspect={def.aspect} size={13} />
                      <span>{def.aspect}</span>
                    </span>
                    <span className={styles.cardCost}>{def.cost}C</span>
                  </div>

                  <div className={styles.emblemWrap}>
                    <TowerEmblem type={id} size={50} />
                  </div>

                  <div className={styles.cardBottom}>
                    <span className={styles.cardName}>{def.name}</span>
                    {!unlocked ? (
                      <span className={styles.lockTag}>
                        <IconLock size={11} />
                        <span>{cost}</span>
                      </span>
                    ) : equipped ? (
                      <span className={styles.equippedTag}>{s.equipped}</span>
                    ) : (
                      <span className={styles.tagMini}>{def.tag}</span>
                    )}
                  </div>
                </button>
              );
            })}
          </section>

          <aside className={styles.showcase} aria-label="Tower showcase">
            <div className={styles.showcaseHead}>
              <div>
                <div className={styles.showcaseAspect}>
                  <AspectIcon aspect={selectedDef.aspect} size={15} />
                  <span style={{ color: ASPECT_COLORS[selectedDef.aspect] }}>
                    {selectedDef.aspect}
                  </span>
                  <span className={styles.showcaseTag}>· {selectedDef.tag}</span>
                </div>
                <h3 className={styles.showcaseName}>{selectedDef.name}</h3>
              </div>
              <span className={styles.showcasePrice}>{selectedDef.cost}C</span>
            </div>

            <div className={styles.previewWrap}>
              <span className={styles.previewBadge}>{s.livePreview}</span>
              <TowerPreviewCanvas towerType={selectedId} />
            </div>

            <div className={styles.statBars}>
              <div className={styles.statRow}>
                <span className={styles.statLabel}>{s.dmg}</span>
                <div className={styles.barTrack}>
                  <div
                    className={styles.barFill}
                    style={{
                      width: `${dmgPct}%`,
                      background: ASPECT_COLORS[selectedDef.aspect],
                    }}
                  />
                </div>
                <span className={styles.statNum}>{selectedDef.damage}</span>
              </div>

              <div className={styles.statRow}>
                <span className={styles.statLabel}>{s.rate}</span>
                <div className={styles.barTrack}>
                  <div
                    className={styles.barFill}
                    style={{ width: `${ratePct}%`, background: '#00F5D4' }}
                  />
                </div>
                <span className={styles.statNum}>{selectedDef.fireRate}/s</span>
              </div>

              <div className={styles.statRow}>
                <span className={styles.statLabel}>{s.range}</span>
                <div className={styles.barTrack}>
                  <div
                    className={styles.barFill}
                    style={{ width: `${rangePct}%`, background: '#A855F7' }}
                  />
                </div>
                <span className={styles.statNum}>{selectedDef.range.toFixed(1)}</span>
              </div>
            </div>

            {!isUnlocked ? (
              <button
                type="button"
                className={`${styles.actionBtn} ${styles.actionUnlock}`}
                disabled={!canAfford}
                onClick={() => onUnlockTower(selectedId)}
              >
                <IconSoulCoin size={15} />
                <span>
                  {canAfford
                    ? `${s.unlock} (${unlockCost})`
                    : `${s.needSouls} (${unlockCost})`}
                </span>
              </button>
            ) : isEquipped ? (
              <button
                type="button"
                className={`${styles.actionBtn} ${styles.actionRemove}`}
                disabled={profile.deck.length <= 1}
                onClick={() => onToggleDeck(selectedId)}
              >
                {s.remove}
              </button>
            ) : (
              <button
                type="button"
                className={`${styles.actionBtn} ${styles.actionEquip}`}
                disabled={deckFull}
                onClick={() => onToggleDeck(selectedId)}
              >
                {deckFull ? s.deckFull : s.equip}
              </button>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
