import type { TowerAspect, TowerTypeId } from '../sim/data/towers';

export const ASPECT_COLORS: Readonly<Record<TowerAspect, string>> = {
  ASH: '#FF6B1A',
  MIRE: '#00D4B4',
  VOID: '#A855F7',
  BONE: '#E61938',
};

interface IconProps {
  size?: number;
  className?: string;
}

export function IconHeartCore({ size = 18, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <polygon
        points="12,3 20,9 12,21 4,9"
        fill="rgba(230, 25, 56, 0.25)"
        stroke="#E61938"
        strokeWidth="1.8"
      />
      <polygon points="12,7 16,10 12,17 8,10" fill="#E61938" />
    </svg>
  );
}

export function IconSoulCoin({ size = 18, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <polygon
        points="12,2 20,7 20,17 12,22 4,17 4,7"
        fill="rgba(224, 169, 109, 0.18)"
        stroke="#E0A96D"
        strokeWidth="1.8"
      />
      <polygon points="12,6.5 16,12 12,17.5 8,12" fill="#E0A96D" />
    </svg>
  );
}

export function IconVexOrb({ size = 18, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" stroke="#A855F7" strokeWidth="1.8" fill="rgba(168, 85, 247, 0.2)" />
      <polygon points="12,6 15.5,12 12,18 8.5,12" fill="#E9D5FF" />
      <path d="M4.5 12H8M16 12H19.5" stroke="#00F5D4" strokeWidth="1.5" />
    </svg>
  );
}

export function IconWaveFlag({ size = 16, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M5 3V21" stroke="#C8D0E0" strokeWidth="2" strokeLinecap="square" />
      <polygon points="6,4 20,7.5 16,11.5 20,14 6,14" fill="rgba(230, 25, 56, 0.35)" stroke="#E61938" strokeWidth="1.6" />
    </svg>
  );
}

export function IconPlay({ size = 16, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <polygon points="7,4 20,12 7,20" fill="currentColor" />
    </svg>
  );
}

export function IconPause({ size = 16, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="6" y="4.5" width="4" height="15" fill="currentColor" />
      <rect x="14" y="4.5" width="4" height="15" fill="currentColor" />
    </svg>
  );
}

export function IconFastForward({ size = 16, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <polygon points="3,5 12,12 3,19" fill="currentColor" />
      <polygon points="12,5 21,12 12,19" fill="currentColor" />
    </svg>
  );
}

export function IconNextWave({ size = 16, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <polygon points="4,5 13,12 4,19" fill="currentColor" />
      <polygon points="11,5 20,12 11,19" stroke="currentColor" strokeWidth="1.8" fill="none" />
      <path d="M21 5V19" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

export function IconAudioOn({ size = 16, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <polygon points="3,9.5 8,9.5 14,4.5 14,19.5 8,14.5 3,14.5" fill="currentColor" />
      <path d="M17 8.5C18.5 10.5 18.5 13.5 17 15.5" stroke="#00F5D4" strokeWidth="1.8" />
      <path d="M19.8 6C22 9.5 22 14.5 19.8 18" stroke="#00F5D4" strokeWidth="1.6" />
    </svg>
  );
}

export function IconAudioOff({ size = 16, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <polygon points="3,9.5 8,9.5 14,4.5 14,19.5 8,14.5 3,14.5" fill="currentColor" opacity="0.6" />
      <path d="M16.5 8.5L21.5 15.5M21.5 8.5L16.5 15.5" stroke="#E61938" strokeWidth="2" />
    </svg>
  );
}

export function IconHome({ size = 16, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <polygon points="12,3 21,10.5 18.5,10.5 18.5,20 14,20 14,14 10,14 10,20 5.5,20 5.5,10.5 3,10.5" stroke="currentColor" strokeWidth="1.8" fill="rgba(200,208,224,0.12)" />
    </svg>
  );
}

export function IconSettings({ size = 18, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <polygon points="12,2.5 15,4.5 18.5,4.5 19.5,8 22,11 20,14.5 21,18 17.5,19.5 15,22 12,20.5 9,22 6.5,19.5 3,18 4,14.5 2,11 4.5,8 5.5,4.5 9,4.5" stroke="currentColor" strokeWidth="1.6" fill="rgba(200,208,224,0.08)" />
      <polygon points="12,8 15.5,10 15.5,14 12,16 8.5,14 8.5,10" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

export function IconArmory({ size = 18, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M5 19L19 5M14 4H20V10" stroke="currentColor" strokeWidth="1.9" />
      <path d="M6 12L12 18" stroke="#E61938" strokeWidth="2" />
      <path d="M4 20L8 16" stroke="currentColor" strokeWidth="2.2" />
    </svg>
  );
}

export function IconBack({ size = 16, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <polyline points="14,5 7,12 14,19" stroke="currentColor" strokeWidth="2.2" />
      <line x1="8" y1="12" x2="20" y2="12" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

export function IconLock({ size = 16, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M7.5 10V7.5C7.5 5 9.5 3.5 12 3.5C14.5 3.5 16.5 5 16.5 7.5V10" stroke="currentColor" strokeWidth="1.8" />
      <polygon points="5,10 19,10 19,20 5,20" fill="rgba(200,208,224,0.12)" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="12" cy="15" r="1.5" fill="currentColor" />
    </svg>
  );
}

export function IconTithe({ size = 18, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <polygon points="12,2.5 21,12 12,21.5 3,12" stroke="#E0A96D" strokeWidth="1.8" fill="rgba(224,169,109,0.16)" />
      <path d="M12 7V17M7.5 11.5L12 7L16.5 11.5" stroke="#E0A96D" strokeWidth="1.9" />
    </svg>
  );
}

export function IconOverVex({ size = 20, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <polygon points="13,2 5,13 11,13 10,22 19,10 13,10" fill="currentColor" />
    </svg>
  );
}

export function IconRiftShackle({ size = 20, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="1.8" strokeDasharray="4 2.5" />
      <polygon points="12,6.5 16.5,12 12,17.5 7.5,12" stroke="#00F5D4" strokeWidth="1.6" fill="rgba(168,85,247,0.35)" />
    </svg>
  );
}

export function IconCataclysm({ size = 20, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <polygon points="12,2 15.5,8.5 22,12 15.5,15.5 12,22 8.5,15.5 2,12 8.5,8.5" fill="rgba(230,25,56,0.28)" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="12" cy="12" r="3" fill="#E9D5FF" />
    </svg>
  );
}

export function IconSell({ size = 15, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <polygon points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5" stroke="currentColor" strokeWidth="1.8" />
      <path d="M9 12H15M12 9V15" stroke="currentColor" strokeWidth="1.8" transform="rotate(45 12 12)" />
    </svg>
  );
}

export function IconTargetFirst({ size = 15, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <polygon points="5,5 15,12 5,19" fill="currentColor" />
      <line x1="18" y1="5" x2="18" y2="19" stroke="currentColor" strokeWidth="2.2" />
    </svg>
  );
}

export function IconTargetStrong({ size = 15, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <polygon points="12,3 20,8 17,19 7,19 4,8" stroke="currentColor" strokeWidth="1.8" fill="rgba(230,25,56,0.25)" />
      <polygon points="12,7 15,12 12,16 9,12" fill="currentColor" />
    </svg>
  );
}

export function IconTargetClose({ size = 15, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="12" cy="12" r="3" fill="currentColor" />
      <path d="M12 2V5M12 19V22M2 12H5M19 12H22" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  );
}

export function IconTargetLast({ size = 15, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <polygon points="19,5 9,12 19,19" fill="currentColor" />
      <line x1="6" y1="5" x2="6" y2="19" stroke="currentColor" strokeWidth="2.2" />
    </svg>
  );
}

export function AspectIcon({
  aspect,
  size = 16,
  className,
}: {
  aspect: TowerAspect;
  size?: number;
  className?: string;
}) {
  const color = ASPECT_COLORS[aspect];
  switch (aspect) {
    case 'ASH':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <polygon points="12,2 19,12 12,22 5,12" fill={`${color}33`} stroke={color} strokeWidth="2" />
          <polygon points="12,7 15,12 12,17 9,12" fill={color} />
        </svg>
      );
    case 'MIRE':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <polygon points="12,3 20,16 12,21 4,16" fill={`${color}30`} stroke={color} strokeWidth="2" />
          <path d="M7 14C9.5 11.5 14.5 16.5 17 14" stroke={color} strokeWidth="2" />
        </svg>
      );
    case 'VOID':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <polygon points="2,12 12,5 22,12 12,19" fill={`${color}30`} stroke={color} strokeWidth="2" />
          <circle cx="12" cy="12" r="3.2" fill="#E9D5FF" />
        </svg>
      );
    case 'BONE':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M5 19L19 5M5 5L19 19" stroke={color} strokeWidth="2.2" />
          <polygon points="12,8.5 15.5,12 12,15.5 8.5,12" fill={color} />
        </svg>
      );
  }
}

export function TowerEmblem({
  type,
  size = 44,
  className,
}: {
  type: TowerTypeId;
  size?: number;
  className?: string;
}) {
  switch (type) {
    case 'CINDER_SPIRE':
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <polygon points="24,4 32,18 28,42 20,42 16,18" fill="rgba(255, 107, 26, 0.2)" stroke="#FF9500" strokeWidth="2.2" />
          <polygon points="24,10 29,20 24,35 19,20" fill="#FF6B1A" />
          <polygon points="14,34 24,28 34,34 38,44 10,44" fill="#181C28" stroke="#C8D0E0" strokeWidth="1.6" />
          <circle cx="24" cy="16" r="2.8" fill="#FFD180" />
        </svg>
      );
    case 'TAR_CENSER':
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <ellipse cx="24" cy="39" rx="16" ry="5.5" fill="rgba(0, 212, 180, 0.22)" stroke="#00D4B4" strokeWidth="1.8" />
          <polygon points="14,16 34,16 38,30 24,37 10,30" fill="#181C28" stroke="#9BA5B4" strokeWidth="2.2" />
          <polygon points="19,10 29,10 31,16 17,16" fill="#6C757D" stroke="#C8D0E0" strokeWidth="1.5" />
          <polygon points="24,20 29,26 24,32 19,26" fill="#00D4B4" />
        </svg>
      );
    case 'SHARD_RAIL':
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <polygon points="24,6 42,14 24,22 6,14" fill="rgba(0, 245, 212, 0.14)" stroke="#00F5D4" strokeWidth="2" />
          <path d="M8 22L40 12" stroke="#E61938" strokeWidth="2.6" />
          <path d="M12 28L42 18" stroke="#00F5D4" strokeWidth="2" />
          <polygon points="16,32 32,32 36,43 12,43" fill="#181C28" stroke="#C8D0E0" strokeWidth="1.8" />
        </svg>
      );
    case 'LANTERN_WARD':
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <circle cx="24" cy="21" r="15" stroke="#72EFDD" strokeWidth="1.4" strokeDasharray="4 3" opacity="0.65" />
          <polygon points="24,7 34,20 24,33 14,20" fill="rgba(114, 239, 221, 0.18)" stroke="#72EFDD" strokeWidth="2.2" />
          <circle cx="24" cy="20" r="4.5" fill="#A855F7" stroke="#E9D5FF" strokeWidth="1.6" />
          <polygon points="17,36 31,36 35,44 13,44" fill="#181C28" stroke="#C8D0E0" strokeWidth="1.6" />
        </svg>
      );
    case 'BONE_REAPER':
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path d="M8 14C17 6 31 6 40 14L33 22C26 16 22 16 15 22Z" fill="rgba(230, 25, 56, 0.35)" stroke="#E61938" strokeWidth="2.2" />
          <path d="M24 14V42" stroke="#C8D0E0" strokeWidth="2.6" />
          <polygon points="15,34 33,34 37,44 11,44" fill="#181C28" stroke="#E61938" strokeWidth="1.8" />
          <polygon points="24,22 28,27 24,32 20,27" fill="#E61938" />
        </svg>
      );
    case 'HEX_CONDUIT':
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <polygon points="24,5 39,14 39,34 24,43 9,34 9,14" fill="rgba(168, 85, 247, 0.16)" stroke="#A855F7" strokeWidth="2" />
          <polyline points="27,9 18,22 25,22 19,37 31,20 24,20" fill="none" stroke="#E9D5FF" strokeWidth="2.2" />
          <circle cx="24" cy="24" r="3" fill="#00F5D4" />
        </svg>
      );
  }
}
