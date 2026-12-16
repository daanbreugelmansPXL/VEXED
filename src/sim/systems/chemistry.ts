import {
  type ChemistryKind,
  findChemistryForPair,
  getChemistryDefinition,
} from '../data/chemistry';
import { getTileType } from '../data/maps';
import type { TowerTypeId } from '../data/towers';
import type {
  BoardState,
  ChemistryLink,
  MapDefinition,
  TowerEntity,
} from '../state/types';

export const CHEMISTRY_ADJACENCY_RADIUS = 1.5;
export const CONDUIT_DAMAGE_MULT = 1.15;
export const CHEMISTRY_VEX_CHARGE = 4.0;
export const CHEMISTRY_CONDUIT_VEX_CHARGE = 4.4;
export const CHEMISTRY_VEX_ICD_TICKS = 60;

export interface ChemistryPreview {
  kind: ChemistryKind;
  name: string;
  accentHex: string;
  partnerTowerId: string;
  partnerGx: number;
  partnerGy: number;
  hasConduit: boolean;
}

function canonicalPairKey(idA: string, idB: string): string {
  return idA < idB ? `${idA}|${idB}` : `${idB}|${idA}`;
}

export function recomputeChemistryLinks(board: BoardState): void {
  const prevProcMap = new Map<string, number>();
  for (const existing of board.chemistryLinks) {
    prevProcMap.set(
      canonicalPairKey(existing.towerAId, existing.towerBId),
      existing.lastVexProcTick,
    );
  }

  const nextLinks: ChemistryLink[] = [];
  for (let i = 0; i < board.towers.length; i += 1) {
    const a = board.towers[i]!;
    for (let j = i + 1; j < board.towers.length; j += 1) {
      const b = board.towers[j]!;
      const dist = Math.hypot(a.gx - b.gx, a.gy - b.gy);
      if (dist > CHEMISTRY_ADJACENCY_RADIUS + 1e-9) continue;

      const def = findChemistryForPair(a.type, b.type);
      if (!def) continue;

      const key = canonicalPairKey(a.id, b.id);
      nextLinks.push({
        id: `chem-${board.boardIndex}-${key}`,
        kind: def.kind,
        towerAId: a.id,
        towerBId: b.id,
        hasConduit: a.onConduit || b.onConduit,
        lastVexProcTick: prevProcMap.get(key) ?? -999,
      });
    }
  }

  board.chemistryLinks = nextLinks;
}

export function isTowerOperational(tower: TowerEntity): boolean {
  return tower.disabledTicks === 0 && tower.overheatTicks === 0;
}

export function isChemistryLinkActive(
  board: BoardState,
  link: ChemistryLink,
): boolean {
  const a = board.towers.find((t) => t.id === link.towerAId);
  const b = board.towers.find((t) => t.id === link.towerBId);
  if (!a || !b) return false;
  return isTowerOperational(a) && isTowerOperational(b);
}

export function getActiveChemistryLinkForTower(
  board: BoardState,
  towerId: string,
  kind: ChemistryKind,
): { link: ChemistryLink; partner: TowerEntity } | null {
  let fallback: { link: ChemistryLink; partner: TowerEntity } | null = null;

  for (const link of board.chemistryLinks) {
    if (link.kind !== kind) continue;
    if (link.towerAId !== towerId && link.towerBId !== towerId) continue;

    const a = board.towers.find((t) => t.id === link.towerAId);
    const b = board.towers.find((t) => t.id === link.towerBId);
    if (!a || !b || !isTowerOperational(a) || !isTowerOperational(b)) continue;

    const partner = a.id === towerId ? b : a;
    if (link.hasConduit) {
      return { link, partner };
    }
    if (!fallback) {
      fallback = { link, partner };
    }
  }

  return fallback;
}

export function grantChemistryVexCharge(
  board: BoardState,
  link: ChemistryLink,
  tick: number,
): number {
  if (tick - link.lastVexProcTick < CHEMISTRY_VEX_ICD_TICKS) {
    return 0;
  }

  link.lastVexProcTick = tick;
  const gain = link.hasConduit ? CHEMISTRY_CONDUIT_VEX_CHARGE : CHEMISTRY_VEX_CHARGE;
  const before = board.vex;
  board.vex = Math.min(board.maxVex, board.vex + gain);
  return board.vex - before;
}

export function previewChemistryAt(
  board: BoardState,
  map: MapDefinition,
  towerType: TowerTypeId,
  gx: number,
  gy: number,
): ChemistryPreview[] {
  const tile = getTileType(map, gx, gy);
  const tileIsConduit = tile === 'CONDUIT';
  const previews: ChemistryPreview[] = [];

  for (const partner of board.towers) {
    const dist = Math.hypot(partner.gx - gx, partner.gy - gy);
    if (dist <= 1e-9 || dist > CHEMISTRY_ADJACENCY_RADIUS + 1e-9) continue;

    const def = findChemistryForPair(towerType, partner.type);
    if (!def) continue;

    previews.push({
      kind: def.kind,
      name: def.name,
      accentHex: def.accentHex,
      partnerTowerId: partner.id,
      partnerGx: partner.gx,
      partnerGy: partner.gy,
      hasConduit: tileIsConduit || partner.onConduit,
    });
  }

  return previews;
}

export function getTowerInspectorLinks(
  board: BoardState,
  towerId: string,
): Array<{
  kind: ChemistryKind;
  name: string;
  accentHex: string;
  active: boolean;
  hasConduit: boolean;
}> {
  const out: Array<{
    kind: ChemistryKind;
    name: string;
    accentHex: string;
    active: boolean;
    hasConduit: boolean;
  }> = [];

  for (const link of board.chemistryLinks) {
    if (link.towerAId !== towerId && link.towerBId !== towerId) continue;
    const def = getChemistryDefinition(link.kind);
    out.push({
      kind: link.kind,
      name: def.name,
      accentHex: def.accentHex,
      active: isChemistryLinkActive(board, link),
      hasConduit: link.hasConduit,
    });
  }

  return out;
}
