import type { EnemyTypeId } from './enemies';

export type WavePreviewTag =
  | 'SWARM'
  | 'ARMORED'
  | 'SHIELD'
  | 'CLOAK'
  | 'BRUTE'
  | 'MINI-BOSS'
  | 'BOSS';

export interface WaveGroup {
  readonly type: EnemyTypeId;
  readonly count: number;
  readonly intervalSec: number;
  readonly startDelaySec: number;
}

export interface WaveDefinition {
  readonly waveNumber: number;
  readonly groups: readonly WaveGroup[];
  readonly previewTags: readonly WavePreviewTag[];
}

export const MAX_WAVES = 15;

export const WAVES: readonly WaveDefinition[] = [
  {
    waveNumber: 1,
    groups: [{ type: 'ASH_SKITTER', count: 12, intervalSec: 0.65, startDelaySec: 0 }],
    previewTags: ['SWARM'],
  },
  {
    waveNumber: 2,
    groups: [{ type: 'ASH_SKITTER', count: 18, intervalSec: 0.5, startDelaySec: 0 }],
    previewTags: ['SWARM'],
  },
  {
    waveNumber: 3,
    groups: [
      { type: 'ASH_SKITTER', count: 10, intervalSec: 0.55, startDelaySec: 0 },
      { type: 'IRON_HUSK', count: 4, intervalSec: 1.1, startDelaySec: 2.0 },
    ],
    previewTags: ['SWARM', 'ARMORED'],
  },
  {
    waveNumber: 4,
    groups: [
      { type: 'ASH_SKITTER', count: 16, intervalSec: 0.45, startDelaySec: 0 },
      { type: 'IRON_HUSK', count: 6, intervalSec: 0.95, startDelaySec: 1.8 },
    ],
    previewTags: ['SWARM', 'ARMORED'],
  },
  {
    waveNumber: 5,
    groups: [
      { type: 'AEGIS_WRAITH', count: 6, intervalSec: 1.0, startDelaySec: 0 },
      { type: 'ASH_SKITTER', count: 12, intervalSec: 0.45, startDelaySec: 1.5 },
    ],
    previewTags: ['SHIELD', 'SWARM'],
  },
  {
    waveNumber: 6,
    groups: [
      { type: 'IRON_HUSK', count: 8, intervalSec: 0.9, startDelaySec: 0 },
      { type: 'AEGIS_WRAITH', count: 8, intervalSec: 0.9, startDelaySec: 2.0 },
    ],
    previewTags: ['ARMORED', 'SHIELD'],
  },
  {
    waveNumber: 7,
    groups: [
      { type: 'VEIL_STALKER', count: 6, intervalSec: 0.95, startDelaySec: 0 },
      { type: 'ASH_SKITTER', count: 14, intervalSec: 0.42, startDelaySec: 1.6 },
    ],
    previewTags: ['CLOAK', 'SWARM'],
  },
  {
    waveNumber: 8,
    groups: [
      { type: 'IRON_HUSK', count: 8, intervalSec: 0.85, startDelaySec: 0 },
      { type: 'AEGIS_WRAITH', count: 8, intervalSec: 0.85, startDelaySec: 1.5 },
      { type: 'VEIL_STALKER', count: 6, intervalSec: 0.9, startDelaySec: 3.0 },
    ],
    previewTags: ['ARMORED', 'SHIELD', 'CLOAK'],
  },
  {
    waveNumber: 9,
    groups: [
      { type: 'CINDER_BRUTE', count: 5, intervalSec: 1.3, startDelaySec: 0 },
      { type: 'ASH_SKITTER', count: 18, intervalSec: 0.38, startDelaySec: 1.2 },
    ],
    previewTags: ['BRUTE', 'SWARM'],
  },
  {
    waveNumber: 10,
    groups: [
      { type: 'GILDED_HUSK', count: 1, intervalSec: 1.0, startDelaySec: 0 },
      { type: 'AEGIS_WRAITH', count: 8, intervalSec: 0.85, startDelaySec: 2.0 },
      { type: 'VEIL_STALKER', count: 6, intervalSec: 0.9, startDelaySec: 4.0 },
    ],
    previewTags: ['MINI-BOSS', 'SHIELD', 'CLOAK'],
  },
  {
    waveNumber: 11,
    groups: [
      { type: 'ASH_SKITTER', count: 24, intervalSec: 0.32, startDelaySec: 0 },
      { type: 'CINDER_BRUTE', count: 8, intervalSec: 1.05, startDelaySec: 1.5 },
    ],
    previewTags: ['SWARM', 'BRUTE'],
  },
  {
    waveNumber: 12,
    groups: [
      { type: 'IRON_HUSK', count: 10, intervalSec: 0.75, startDelaySec: 0 },
      { type: 'AEGIS_WRAITH', count: 10, intervalSec: 0.75, startDelaySec: 1.5 },
      { type: 'VEIL_STALKER', count: 10, intervalSec: 0.75, startDelaySec: 3.0 },
    ],
    previewTags: ['ARMORED', 'SHIELD', 'CLOAK'],
  },
  {
    waveNumber: 13,
    groups: [
      { type: 'CINDER_BRUTE', count: 10, intervalSec: 0.95, startDelaySec: 0 },
      { type: 'VEIL_STALKER', count: 12, intervalSec: 0.7, startDelaySec: 2.0 },
    ],
    previewTags: ['BRUTE', 'CLOAK'],
  },
  {
    waveNumber: 14,
    groups: [
      { type: 'IRON_HUSK', count: 14, intervalSec: 0.65, startDelaySec: 0 },
      { type: 'AEGIS_WRAITH', count: 12, intervalSec: 0.65, startDelaySec: 1.5 },
      { type: 'CINDER_BRUTE', count: 10, intervalSec: 0.85, startDelaySec: 3.0 },
      { type: 'ASH_SKITTER', count: 20, intervalSec: 0.3, startDelaySec: 4.5 },
    ],
    previewTags: ['ARMORED', 'SHIELD', 'BRUTE', 'SWARM'],
  },
  {
    waveNumber: 15,
    groups: [
      { type: 'VEXED_WARDEN', count: 1, intervalSec: 1.0, startDelaySec: 0 },
      { type: 'AEGIS_WRAITH', count: 8, intervalSec: 0.8, startDelaySec: 2.5 },
      { type: 'IRON_HUSK', count: 8, intervalSec: 0.8, startDelaySec: 4.5 },
    ],
    previewTags: ['BOSS', 'SHIELD', 'ARMORED'],
  },
];

export function getWaveDefinition(waveNumber: number): WaveDefinition | undefined {
  return WAVES[waveNumber - 1];
}
