import type { TowerTypeId } from './towers';

export type ChemistryKind =
  | 'IGNITE_OIL'
  | 'PRISM_SHATTER'
  | 'CURSED_HARVEST'
  | 'VOLATILE_MIRE';

export interface ChemistryDefinition {
  readonly kind: ChemistryKind;
  readonly name: string;
  readonly pair: readonly [TowerTypeId, TowerTypeId];
  readonly accentHex: string;
}

export const CHEMISTRY_DEFINITIONS: readonly ChemistryDefinition[] = [
  {
    kind: 'IGNITE_OIL',
    name: 'Ignite Oil',
    pair: ['TAR_CENSER', 'CINDER_SPIRE'],
    accentHex: '#FF9500',
  },
  {
    kind: 'PRISM_SHATTER',
    name: 'Prism Shatter',
    pair: ['LANTERN_WARD', 'SHARD_RAIL'],
    accentHex: '#00F5D4',
  },
  {
    kind: 'CURSED_HARVEST',
    name: 'Cursed Harvest',
    pair: ['BONE_REAPER', 'HEX_CONDUIT'],
    accentHex: '#FF3B30',
  },
  {
    kind: 'VOLATILE_MIRE',
    name: 'Volatile Mire',
    pair: ['TAR_CENSER', 'HEX_CONDUIT'],
    accentHex: '#9D4EDD',
  },
];

export function findChemistryForPair(
  a: TowerTypeId,
  b: TowerTypeId,
): ChemistryDefinition | null {
  for (const def of CHEMISTRY_DEFINITIONS) {
    const [p0, p1] = def.pair;
    if ((a === p0 && b === p1) || (a === p1 && b === p0)) {
      return def;
    }
  }
  return null;
}

export function getChemistryDefinition(
  kind: ChemistryKind,
): ChemistryDefinition {
  return CHEMISTRY_DEFINITIONS.find((d) => d.kind === kind)!;
}
