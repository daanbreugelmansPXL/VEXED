import {
  CONTRACT_BREAK_LEAKS,
  HEX_CONTRACT_DEFINITIONS,
  type HexContractId,
} from '../sim/data/contracts';
import type { ActiveHexContract } from '../sim/state/types';
import styles from './HexContractBar.module.css';

export interface HexContractBarProps {
  offeredContracts: HexContractId[];
  activeContract: ActiveHexContract | null;
  onAccept: (contractId: HexContractId) => void;
  onDismiss: () => void;
}

export function HexContractBar({
  offeredContracts,
  activeContract,
  onAccept,
  onDismiss,
}: HexContractBarProps) {
  if (!activeContract && offeredContracts.length === 0) {
    return null;
  }

  if (activeContract) {
    const def = HEX_CONTRACT_DEFINITIONS[activeContract.id];
    const pct = Math.max(
      0,
      Math.min(100, (activeContract.remainingTicks / activeContract.totalTicks) * 100),
    );
    const secLeft = (activeContract.remainingTicks / 60).toFixed(1);
    const isFull = activeContract.leaksTaken === 0;

    return (
      <aside className={styles.container} aria-label="Active Hex Contract">
        <div className={styles.activeCard}>
          <div className={styles.activeTop}>
            <span className={styles.cardName}>{def.name}</span>
            <span className={styles.activeTimer}>{secLeft}s</span>
          </div>
          <div className={styles.progressTrack}>
            <div className={styles.progressFill} style={{ width: `${pct}%` }} />
          </div>
          <div className={styles.activeMeta}>
            <span className={styles.leaksBadge}>
              LEAKS: {activeContract.leaksTaken}/{CONTRACT_BREAK_LEAKS - 1}
            </span>
            <span className={isFull ? styles.tierFull : styles.tierHalf}>
              {isFull ? 'FULL (100% +15 VEX)' : 'HALF (50%)'}
            </span>
          </div>
        </div>
      </aside>
    );
  }

  return (
    <aside className={styles.container} aria-label="Hex Contract offers">
      <div className={styles.offerHeader}>
        <span className={styles.offerTitle}>HEX CONTRACT OFFER</span>
        <button type="button" className={styles.skipBtn} onClick={onDismiss}>
          SKIP
        </button>
      </div>

      {offeredContracts.map((id) => {
        const def = HEX_CONTRACT_DEFINITIONS[id];
        return (
          <div key={id} className={styles.card}>
            <div className={styles.cardName}>{def.name}</div>
            <div className={styles.riskText}>RISK: {def.riskSummary}</div>
            <div className={styles.rewardText}>REWARD: {def.rewardSummary}</div>
            <button
              type="button"
              className={styles.acceptBtn}
              onClick={() => onAccept(id)}
            >
              ACCEPT CONTRACT
            </button>
          </div>
        );
      })}
    </aside>
  );
}
