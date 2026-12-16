import { Container, Graphics, Text } from 'pixi.js';
import type { SimEvent } from '../sim/core/events';
import { getChemistryDefinition } from '../sim/data/chemistry';
import type { EnemyTypeId } from '../sim/data/enemies';
import { getTileType } from '../sim/data/maps';
import { TOWER_DEFINITIONS, type TowerTypeId } from '../sim/data/towers';
import { TOWER_UPGRADE_TREES } from '../sim/data/upgrades';
import type {
  BoardState,
  EnemyEntity,
  GridPoint,
  MapDefinition,
  TileType,
  TowerEntity,
} from '../sim/state/types';
import {
  isChemistryLinkActive,
  previewChemistryAt,
} from '../sim/systems/chemistry';
import {
  OVERHEAT_DURATION_TICKS,
  RIFT_SHACKLE_RADIUS,
  isTowerEligibleForOverVex,
} from '../sim/systems/powers';
import { canPlaceTower } from '../sim/systems/towers';
import {
  getEffectiveTowerRange,
  getSovereignAllyId,
} from '../sim/systems/upgrades';
import {
  IDENTITY_CAMERA,
  PATH_RECESS,
  PILLAR_HEIGHT,
  TILE_DEPTH,
  TILE_H,
  TILE_W,
  computeIsoCamera,
  gridToIso,
  isoToGrid,
  isoToTile,
  type IsoCamera,
  type IsoPoint,
} from './iso/projection';
import { FloatingTextLayer } from './juice/FloatingTextLayer';
import { ParticleLayer } from './juice/ParticleLayer';

export const PALETTE = {
  bg: 0x0d0f14,
  buildTop: 0x1a1e29,
  buildBorder: 0x2a3042,
  buildLeft: 0x131720,
  buildRight: 0x0e1118,

  pathTop: 0x11141c,
  pathBorder: 0x1f2536,
  pathLeft: 0x0c0f16,
  pathRight: 0x090b10,
  pathChevron: 0x3b445e,

  conduitCyan: 0x00f5d4,
  conduitViolet: 0x9d4edd,

  pillarTop: 0x202636,
  pillarTrim: 0x353f57,
  pillarLeft: 0x151924,
  pillarRight: 0x0d1018,

  spawn: 0xff3b30,
  exit: 0x00f5d4,

  hoverValid: 0x00f5d4,
  hoverInvalid: 0xff3b30,

  skitterOrange: 0xff9500,
  skitterCore: 0xffd180,
  huskSteel: 0x8d99ae,
  huskTrim: 0x4a5568,
  huskHighlight: 0xcbd5e1,
  wraithCyan: 0x00f5d4,
  stalkerViolet: 0x9d4edd,
  stalkerEyes: 0xe0aaff,
  bruteCrimson: 0xff3b30,
  brutePlate: 0x3a1218,
  titheGold: 0xe0a96d,

  tarSlate: 0x6c757d,
  tarLight: 0x9ba5b4,
  lanternMint: 0x72efdd,

  hpBarFill: 0xff3b30,
  shieldBarFill: 0x00f5d4,
  barBg: 0x0d0f14,
  barBorder: 0x2a3042,
} as const;

export interface HoveredTile {
  x: number;
  y: number;
  tileType: TileType;
}

export type PowerTargetMode = 'OVER_VEX' | 'RIFT_SHACKLE' | null;

interface EnemyVisual {
  root: Container;
  shadow: Graphics;
  body: Graphics;
  overlay: Graphics;
  bars: Graphics;
  type: EnemyTypeId;
  lastHp: number;
  lastShield: number;
  lastCloaked: boolean;
  lastEnraged: boolean;
  lastFlash: boolean;
}

interface TowerVisual {
  root: Container;
  base: Graphics;
  turret: Graphics;
  overlay: Graphics;
  type: TowerTypeId;
}

type ActiveVfx =
  | {
      kind: 'BEAM';
      origin: GridPoint;
      target: GridPoint;
      color: number;
      age: number;
      duration: number;
    }
  | {
      kind: 'CHAIN';
      origin: GridPoint;
      points: GridPoint[];
      color: number;
      age: number;
      duration: number;
    }
  | {
      kind: 'CLEAVE';
      origin: GridPoint;
      radius: number;
      age: number;
      duration: number;
    }
  | {
      kind: 'SPLASH';
      x: number;
      y: number;
      radius: number;
      color: number;
      age: number;
      duration: number;
    }
  | {
      kind: 'PIERCE_TRAIL';
      origin: GridPoint;
      target: GridPoint;
      color: number;
      age: number;
      duration: number;
    }
  | {
      kind: 'CATACLYSM_PILLAR';
      points: GridPoint[];
      age: number;
      duration: number;
    };

const HALF_W = TILE_W * 0.5;
const HALF_H = TILE_H * 0.5;

function tileDiamondPoints(cx: number, cy: number, scale = 1): number[] {
  const hw = HALF_W * scale;
  const hh = HALF_H * scale;
  return [cx, cy - hh, cx + hw, cy, cx, cy + hh, cx - hw, cy];
}

function drawIsoPrism(
  g: Graphics,
  cx: number,
  cy: number,
  topYOffset: number,
  bottomYOffset: number,
  colors: {
    top: number;
    left: number;
    right: number;
    border: number;
    borderAlpha?: number;
  },
): void {
  const topY = cy + topYOffset;
  const botY = cy + bottomYOffset;

  const topN: IsoPoint = { x: cx, y: topY - HALF_H };
  const topE: IsoPoint = { x: cx + HALF_W, y: topY };
  const topS: IsoPoint = { x: cx, y: topY + HALF_H };
  const topW: IsoPoint = { x: cx - HALF_W, y: topY };

  const botE: IsoPoint = { x: cx + HALF_W, y: botY };
  const botS: IsoPoint = { x: cx, y: botY + HALF_H };
  const botW: IsoPoint = { x: cx - HALF_W, y: botY };

  g.poly([topW.x, topW.y, topS.x, topS.y, botS.x, botS.y, botW.x, botW.y]).fill({
    color: colors.left,
  });

  g.poly([topS.x, topS.y, topE.x, topE.y, botE.x, botE.y, botS.x, botS.y]).fill({
    color: colors.right,
  });

  g.poly([topN.x, topN.y, topE.x, topE.y, topS.x, topS.y, topW.x, topW.y])
    .fill({ color: colors.top })
    .stroke({
      width: 1.25,
      color: colors.border,
      alpha: colors.borderAlpha ?? 1,
    });
}

function drawDashedLine(
  g: Graphics,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  dashLen: number,
  gapLen: number,
  offset: number,
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const total = Math.hypot(dx, dy);
  if (total < 1) return;

  const ux = dx / total;
  const uy = dy / total;
  const step = dashLen + gapLen;
  let d = (offset % step) - step;

  while (d < total) {
    const start = Math.max(0, d);
    const end = Math.min(total, d + dashLen);
    if (end > start) {
      g.moveTo(x1 + ux * start, y1 + uy * start).lineTo(
        x1 + ux * end,
        y1 + uy * end,
      );
    }
    d += step;
  }
}

function getBodyCenterYOffset(type: EnemyTypeId): number {
  switch (type) {
    case 'GILDED_HUSK':
      return -22;
    case 'VEXED_WARDEN':
      return -28;
    case 'CINDER_BRUTE':
      return -18;
    case 'AEGIS_WRAITH':
      return -16;
    default:
      return -13;
  }
}

function getTowerAccentColor(type: TowerTypeId): number {
  switch (type) {
    case 'CINDER_SPIRE':
      return PALETTE.skitterOrange;
    case 'TAR_CENSER':
      return PALETTE.tarLight;
    case 'SHARD_RAIL':
      return PALETTE.conduitCyan;
    case 'LANTERN_WARD':
      return PALETTE.lanternMint;
    case 'BONE_REAPER':
      return PALETTE.bruteCrimson;
    case 'HEX_CONDUIT':
      return PALETTE.conduitViolet;
  }
}

function getTowerMuzzleYOffset(type: TowerTypeId): number {
  switch (type) {
    case 'SHARD_RAIL':
      return -26;
    case 'HEX_CONDUIT':
      return -28;
    case 'LANTERN_WARD':
      return -24;
    case 'CINDER_SPIRE':
      return -25;
    case 'BONE_REAPER':
      return -15;
    case 'TAR_CENSER':
      return -14;
  }
}

function getEnemyJuiceColor(type: EnemyTypeId): number {
  switch (type) {
    case 'ASH_SKITTER':
      return PALETTE.skitterOrange;
    case 'IRON_HUSK':
      return PALETTE.huskSteel;
    case 'AEGIS_WRAITH':
      return PALETTE.wraithCyan;
    case 'VEIL_STALKER':
      return PALETTE.stalkerViolet;
    case 'CINDER_BRUTE':
      return PALETTE.bruteCrimson;
    case 'TITHE_WISP':
      return PALETTE.titheGold;
    case 'GILDED_HUSK':
      return PALETTE.titheGold;
    case 'VEXED_WARDEN':
      return PALETTE.bruteCrimson;
  }
}

export class BoardRenderer {
  private readonly map: MapDefinition;
  private readonly boardContainer = new Container();
  private readonly underShadowLayer = new Graphics();
  private readonly terrainLayer = new Graphics();
  private readonly conduitPulseLayer = new Graphics();
  private readonly portalLayer = new Graphics();
  private readonly groundZoneLayer = new Graphics();
  private readonly rangeOverlayLayer = new Graphics();
  private readonly chemistryLayer = new Graphics();
  private readonly hoverTerrainLayer = new Graphics();
  private readonly entityLayer = new Container();
  private readonly vfxLayer = new Graphics();
  private readonly particleLayer = new ParticleLayer();
  private readonly floatingTextLayer = new FloatingTextLayer();
  private readonly hoverElevatedLayer = new Graphics();

  private readonly enemyVisuals = new Map<string, EnemyVisual>();
  private readonly towerVisuals = new Map<string, TowerVisual>();
  private readonly previewGhostContainer = new Container();
  private readonly previewGhostGraphic = new Graphics();
  private readonly previewLabelText: Text;
  private readonly activeVfx: ActiveVfx[] = [];
  private readonly procFlashTimers = new Map<string, number>();

  private camera: IsoCamera = IDENTITY_CAMERA;
  private hovered: HoveredTile | null = null;
  private pointerGrid: { gx: number; gy: number } | null = null;
  private buildPreviewType: TowerTypeId | null = null;
  private selectedTowerId: string | null = null;
  private powerTargetMode: PowerTargetMode = null;
  private viewportWidth = 1280;
  private viewportHeight = 720;
  private shakeIntensity = 0;
  private screenShakeEnabled = true;

  constructor(stage: Container, map: MapDefinition) {
    this.map = map;

    this.entityLayer.sortableChildren = true;
    this.previewGhostContainer.visible = false;
    this.previewGhostContainer.addChild(this.previewGhostGraphic);
    this.entityLayer.addChild(this.previewGhostContainer);

    this.previewLabelText = new Text({
      text: '',
      style: {
        fontFamily: 'Consolas, JetBrains Mono, monospace',
        fontSize: 12,
        fontWeight: 'bold',
        fill: 0x00f5d4,
        stroke: { color: 0x0d0f14, width: 3 },
      },
    });
    this.previewLabelText.anchor.set(0.5, 1);
    this.previewLabelText.visible = false;

    this.boardContainer.addChild(
      this.underShadowLayer,
      this.terrainLayer,
      this.conduitPulseLayer,
      this.portalLayer,
      this.groundZoneLayer,
      this.rangeOverlayLayer,
      this.chemistryLayer,
      this.hoverTerrainLayer,
      this.entityLayer,
      this.vfxLayer,
      this.particleLayer,
      this.floatingTextLayer,
      this.hoverElevatedLayer,
      this.previewLabelText,
    );

    stage.addChild(this.boardContainer);

    this.buildStaticArena();
  }

  getCamera(): IsoCamera {
    return this.camera;
  }

  getHoveredTile(): HoveredTile | null {
    return this.hovered;
  }

  setBuildPreview(towerType: TowerTypeId | null): void {
    if (this.buildPreviewType === towerType) return;
    this.buildPreviewType = towerType;
    if (towerType) {
      this.drawTowerSilhouette(this.previewGhostGraphic, towerType);
    } else {
      this.previewGhostGraphic.clear();
      this.previewGhostContainer.visible = false;
      this.previewLabelText.visible = false;
    }
  }

  setSelectedTower(towerId: string | null): void {
    this.selectedTowerId = towerId;
  }

  setPowerTargetMode(mode: PowerTargetMode): void {
    this.powerTargetMode = mode;
  }

  setScreenShakeEnabled(enabled: boolean): void {
    this.screenShakeEnabled = enabled;
    if (!enabled) {
      this.shakeIntensity = 0;
      this.boardContainer.position.set(this.camera.originX, this.camera.originY);
    }
  }

  private addShake(amount: number): void {
    if (!this.screenShakeEnabled) return;
    this.shakeIntensity = Math.min(7, Math.max(this.shakeIntensity, amount));
  }

  ingestEvents(events: readonly SimEvent[]): void {
    for (const ev of events) {
      if (ev.type === 'MATCH_RESTARTED') {
        this.activeVfx.length = 0;
        this.procFlashTimers.clear();
        this.particleLayer.clearAll();
        this.floatingTextLayer.clear();
        this.shakeIntensity = 0;
        this.boardContainer.position.set(this.camera.originX, this.camera.originY);
        continue;
      }

      if (ev.type === 'TOWER_FIRED') {
        if (ev.attackKind === 'INSTANT_BEAM' && ev.points[0]) {
          this.activeVfx.push({
            kind: 'BEAM',
            origin: ev.origin,
            target: ev.points[0],
            color: PALETTE.lanternMint,
            age: 0,
            duration: 0.14,
          });
        } else if (ev.attackKind === 'CHAIN_LIGHTNING' && ev.points.length > 0) {
          this.activeVfx.push({
            kind: 'CHAIN',
            origin: ev.origin,
            points: ev.points,
            color: PALETTE.conduitViolet,
            age: 0,
            duration: 0.18,
          });
        } else if (ev.attackKind === 'MELEE_CLEAVE') {
          this.activeVfx.push({
            kind: 'CLEAVE',
            origin: ev.origin,
            radius: ev.cleaveRadius ?? 1.7,
            age: 0,
            duration: 0.18,
          });
        } else if (ev.attackKind === 'PIERCE_LINE' && ev.points[0]) {
          this.activeVfx.push({
            kind: 'PIERCE_TRAIL',
            origin: ev.origin,
            target: ev.points[0],
            color: PALETTE.conduitCyan,
            age: 0,
            duration: 0.15,
          });
        }
      } else if (ev.type === 'SPLASH_IMPACT') {
        this.activeVfx.push({
          kind: 'SPLASH',
          x: ev.x,
          y: ev.y,
          radius: ev.radius,
          color:
            ev.towerType === 'TAR_CENSER'
              ? PALETTE.tarSlate
              : PALETTE.skitterOrange,
          age: 0,
          duration: 0.24,
        });
      } else if (ev.type === 'VEX_DETONATED') {
        this.activeVfx.push({
          kind: 'SPLASH',
          x: ev.x,
          y: ev.y,
          radius: ev.radius,
          color: PALETTE.conduitViolet,
          age: 0,
          duration: 0.3,
        });
        const pos = gridToIso(ev.x, ev.y, IDENTITY_CAMERA);
        this.particleLayer.spawnBurst({
          x: pos.x,
          y: pos.y - 12,
          count: 10,
          colors: [PALETTE.conduitViolet, PALETTE.stalkerEyes],
          speedMin: 60,
          speedMax: 145,
        });
        this.addShake(1.8);
      } else if (ev.type === 'CHEMISTRY_PROC') {
        this.procFlashTimers.set(ev.linkId, 0.3);
        const procPos = gridToIso(ev.origin.x, ev.origin.y, IDENTITY_CAMERA);
        this.particleLayer.spawnBurst({
          x: procPos.x,
          y: procPos.y - 10,
          count: 8,
          colors: [PALETTE.conduitCyan, PALETTE.skitterOrange],
          speedMin: 50,
          speedMax: 120,
        });

        if (ev.kind === 'IGNITE_OIL') {
          this.activeVfx.push({
            kind: 'SPLASH',
            x: ev.origin.x,
            y: ev.origin.y,
            radius: ev.radius ?? 1.3,
            color: PALETTE.bruteCrimson,
            age: 0,
            duration: 0.3,
          });
        } else if (ev.kind === 'PRISM_SHATTER') {
          for (const pt of ev.points) {
            this.activeVfx.push({
              kind: 'PIERCE_TRAIL',
              origin: ev.origin,
              target: pt,
              color: PALETTE.lanternMint,
              age: 0,
              duration: 0.22,
            });
          }
        } else if (ev.kind === 'CURSED_HARVEST' && ev.points.length > 0) {
          this.activeVfx.push({
            kind: 'CHAIN',
            origin: ev.origin,
            points: ev.points,
            color: PALETTE.bruteCrimson,
            age: 0,
            duration: 0.24,
          });
        }
      } else if (ev.type === 'POWER_ACTIVATED') {
        if (ev.power === 'RIFT_SHACKLE' && ev.x !== undefined && ev.y !== undefined) {
          this.activeVfx.push({
            kind: 'SPLASH',
            x: ev.x,
            y: ev.y,
            radius: ev.radius ?? RIFT_SHACKLE_RADIUS,
            color: PALETTE.conduitViolet,
            age: 0,
            duration: 0.45,
          });
        } else if (ev.power === 'OVER_VEX' && ev.x !== undefined && ev.y !== undefined) {
          this.activeVfx.push({
            kind: 'SPLASH',
            x: ev.x,
            y: ev.y,
            radius: 0.9,
            color: PALETTE.skitterOrange,
            age: 0,
            duration: 0.35,
          });
        } else if (ev.power === 'CATACLYSM' && ev.points && ev.points.length > 0) {
          this.activeVfx.push({
            kind: 'CATACLYSM_PILLAR',
            points: ev.points,
            age: 0,
            duration: 0.4,
          });
          this.addShake(6.5);
        } else if (ev.power === 'CATACLYSM') {
          this.addShake(6.5);
        }
      } else if (ev.type === 'GROUND_PULSE') {
        const pulseColor = Number.parseInt(ev.colorHex.slice(1), 16);
        this.activeVfx.push({
          kind: 'SPLASH',
          x: ev.x,
          y: ev.y,
          radius: ev.radius,
          color: Number.isNaN(pulseColor) ? PALETTE.conduitCyan : pulseColor,
          age: 0,
          duration: 0.34,
        });
      } else if (ev.type === 'ENEMY_DAMAGED') {
        const total = ev.shieldDamage + ev.hpDamage;
        const pos = gridToIso(ev.x, ev.y, IDENTITY_CAMERA);
        const jitterX = (((ev.tick * 37 + Math.round(total * 13)) % 17) - 8) * 1.1;
        if (ev.isVexCrit && total >= 6) {
          this.floatingTextLayer.spawn({
            text: `${Math.round(total)}!`,
            x: pos.x + jitterX,
            y: pos.y - 28,
            color: PALETTE.conduitViolet,
            strokeColor: 0xe9d5ff,
            fontSize: 15,
            popScale: 1.42,
            duration: 0.72,
            vy: -32,
          });
        } else if (!ev.isVexCrit && total >= 40) {
          this.floatingTextLayer.spawn({
            text: `${Math.round(total)}`,
            x: pos.x + jitterX,
            y: pos.y - 24,
            color: total >= 80 ? PALETTE.bruteCrimson : PALETTE.skitterOrange,
            strokeColor: 0x0d0f14,
            fontSize: 13,
            popScale: 1.24,
            duration: 0.65,
            vy: -26,
          });
        }
      } else if (ev.type === 'ENEMY_KILLED') {
        const pos = gridToIso(ev.x, ev.y, IDENTITY_CAMERA);
        const isBoss =
          ev.enemyType === 'GILDED_HUSK' || ev.enemyType === 'VEXED_WARDEN';
        this.particleLayer.spawnBurst({
          x: pos.x,
          y: pos.y - 12,
          count: isBoss ? 16 : 8,
          colors: [getEnemyJuiceColor(ev.enemyType), 0xf3f6fc],
          speedMin: isBoss ? 70 : 45,
          speedMax: isBoss ? 170 : 120,
          sizeMin: isBoss ? 3.5 : 2.5,
          sizeMax: isBoss ? 7.0 : 5.0,
        });
        if (ev.bounty >= 10) {
          this.floatingTextLayer.spawn({
            text: `+${ev.bounty}g`,
            x: pos.x,
            y: pos.y - 34,
            color: PALETTE.titheGold,
            strokeColor: 0x0d0f14,
            fontSize: 13,
            popScale: 1.22,
            duration: 0.8,
            vy: -28,
          });
        }
        if (isBoss) {
          this.addShake(6.5);
        }
      } else if (ev.type === 'ECO_TICK') {
        const pos = gridToIso(this.map.exit.x, this.map.exit.y, IDENTITY_CAMERA);
        this.floatingTextLayer.spawn({
          text: `+${ev.amount} ECO`,
          x: pos.x,
          y: pos.y - 32,
          color: PALETTE.titheGold,
          strokeColor: 0x0d0f14,
          fontSize: 14,
          popScale: 1.3,
          duration: 0.95,
          vy: -24,
        });
      } else if (ev.type === 'TOWER_EVOLVED') {
        const pos = gridToIso(ev.gx, ev.gy, IDENTITY_CAMERA);
        this.floatingTextLayer.spawn({
          text: 'EVOLVED!',
          x: pos.x,
          y: pos.y - 44,
          color: PALETTE.conduitCyan,
          strokeColor: PALETTE.conduitViolet,
          fontSize: 15,
          popScale: 1.5,
          duration: 1.05,
          vy: -26,
        });
        this.particleLayer.spawnBurst({
          x: pos.x,
          y: pos.y - 14,
          count: 18,
          colors: [PALETTE.titheGold, PALETTE.conduitViolet, PALETTE.conduitCyan],
          speedMin: 80,
          speedMax: 155,
          lifeMin: 0.38,
          lifeMax: 0.65,
          ring: true,
        });
        this.addShake(5.0);
      } else if (ev.type === 'CONTRACT_RESOLVED') {
        const pos = gridToIso(5.5, 1.5, IDENTITY_CAMERA);
        this.floatingTextLayer.spawn({
          text:
            ev.outcome === 'BROKEN'
              ? 'CONTRACT BROKEN'
              : `CONTRACT CLEAR +${ev.ecoGain} ECO`,
          x: pos.x,
          y: pos.y - 26,
          color: ev.outcome === 'BROKEN' ? PALETTE.bruteCrimson : PALETTE.conduitCyan,
          strokeColor: 0x0d0f14,
          fontSize: 15,
          popScale: 1.35,
          duration: 1.25,
          vy: -20,
        });
      } else if (ev.type === 'ENEMY_LEAKED') {
        this.addShake(3.5);
      } else if (ev.type === 'BOSS_THRESHOLD_TRIGGERED') {
        this.addShake(5.0);
      }
    }
  }

  resize(width: number, height: number): void {
    this.viewportWidth = Math.max(1, width);
    this.viewportHeight = Math.max(1, height);
    this.camera = computeIsoCamera(
      this.viewportWidth,
      this.viewportHeight,
      this.map.cols,
      this.map.rows,
      { top: 72, right: 28, bottom: 138, left: 28 },
    );

    this.boardContainer.position.set(this.camera.originX, this.camera.originY);
    this.boardContainer.scale.set(this.camera.scale);
  }

  handlePointerMove(screenX: number, screenY: number): HoveredTile | null {
    this.pointerGrid = isoToGrid(screenX, screenY, this.camera);

    const tile = isoToTile(
      screenX,
      screenY,
      this.camera,
      this.map.cols,
      this.map.rows,
    );

    if (!tile) {
      this.clearHover();
      return null;
    }

    const tileType = getTileType(this.map, tile.x, tile.y);
    if (
      this.hovered &&
      this.hovered.x === tile.x &&
      this.hovered.y === tile.y &&
      this.hovered.tileType === tileType
    ) {
      return this.hovered;
    }

    this.hovered = { x: tile.x, y: tile.y, tileType };
    this.redrawHover();
    return this.hovered;
  }

  clearHover(): void {
    this.pointerGrid = null;
    if (!this.hovered) return;
    this.hovered = null;
    this.hoverTerrainLayer.clear();
    this.hoverElevatedLayer.clear();
  }

  render(
    board: BoardState,
    alpha: number,
    elapsedVisualSec: number,
    currentTick = 0,
    dtSec = 1 / 60,
  ): void {
    if (this.shakeIntensity > 0) {
      const ox =
        Math.sin(elapsedVisualSec * 67) * this.shakeIntensity +
        Math.cos(elapsedVisualSec * 41) * this.shakeIntensity * 0.45;
      const oy =
        Math.cos(elapsedVisualSec * 59) * this.shakeIntensity * 0.85 +
        Math.sin(elapsedVisualSec * 47) * this.shakeIntensity * 0.35;
      this.boardContainer.position.set(
        this.camera.originX + ox,
        this.camera.originY + oy,
      );
      this.shakeIntensity *= Math.exp(-16 * Math.max(0, dtSec));
      if (this.shakeIntensity < 0.15) {
        this.shakeIntensity = 0;
        this.boardContainer.position.set(this.camera.originX, this.camera.originY);
      }
    }

    this.drawDynamicConduits(elapsedVisualSec);
    this.drawDynamicPortals(elapsedVisualSec);
    this.drawGroundZones(board, elapsedVisualSec);
    this.drawRangeAndPreview(board, elapsedVisualSec);
    this.drawChemistryTethers(board, elapsedVisualSec, dtSec);
    this.syncTowers(board, elapsedVisualSec, currentTick);
    this.syncEnemies(board, alpha, elapsedVisualSec, currentTick);
    this.drawVfxAndProjectiles(board, alpha, dtSec);
    this.particleLayer.update(dtSec);
    this.floatingTextLayer.update(dtSec);
  }

  destroy(): void {
    this.enemyVisuals.clear();
    this.towerVisuals.clear();
    this.activeVfx.length = 0;
    this.procFlashTimers.clear();
    this.particleLayer.clearAll();
    this.floatingTextLayer.clear();
    this.boardContainer.destroy({ children: true });
  }

  private drawGroundZones(board: BoardState, elapsedSec: number): void {
    this.groundZoneLayer.clear();
    if (board.zones.length === 0) return;

    for (const zone of board.zones) {
      const c = gridToIso(zone.x, zone.y, IDENTITY_CAMERA);
      const rx = zone.radius * HALF_W * Math.SQRT2;
      const ry = zone.radius * HALF_H * Math.SQRT2;
      const fade = Math.min(1, zone.remainingSec / 0.6);
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 7 + zone.x + zone.y);

      if (zone.kind === 'SLAG_FIRE') {
        this.groundZoneLayer
          .ellipse(c.x, c.y + PATH_RECESS, rx, ry)
          .fill({ color: PALETTE.skitterOrange, alpha: (0.2 + 0.08 * pulse) * fade })
          .stroke({ width: 1.8, color: PALETTE.bruteCrimson, alpha: 0.85 * fade });
        this.groundZoneLayer
          .ellipse(c.x, c.y + PATH_RECESS, rx * 0.55, ry * 0.55)
          .fill({ color: PALETTE.bruteCrimson, alpha: 0.25 * fade });
      } else if (zone.kind === 'TAR_POOL') {
        this.groundZoneLayer
          .ellipse(c.x, c.y + PATH_RECESS, rx, ry)
          .fill({ color: 0x241936, alpha: 0.55 * fade })
          .stroke({ width: 1.8, color: PALETTE.tarSlate, alpha: 0.85 * fade });
        this.groundZoneLayer
          .circle(c.x - rx * 0.25, c.y + PATH_RECESS, 2.5 + pulse * 1.2)
          .fill({ color: PALETTE.conduitViolet, alpha: 0.5 * fade });
      } else {
        // RIFT_TRAIL
        this.groundZoneLayer
          .ellipse(c.x, c.y + PATH_RECESS, rx, ry)
          .fill({ color: PALETTE.conduitCyan, alpha: (0.18 + 0.08 * pulse) * fade })
          .stroke({ width: 1.8, color: PALETTE.conduitViolet, alpha: 0.9 * fade });
      }
    }
  }

  private drawIsoRangeEllipse(
    g: Graphics,
    gx: number,
    gy: number,
    rangeTiles: number,
    color: number,
    fillAlpha: number,
    strokeAlpha: number,
  ): void {
    const center = gridToIso(gx, gy, IDENTITY_CAMERA);
    const rx = rangeTiles * HALF_W * Math.SQRT2;
    const ry = rangeTiles * HALF_H * Math.SQRT2;

    g.ellipse(center.x, center.y, rx, ry)
      .fill({ color, alpha: fillAlpha })
      .stroke({ width: 1.8, color, alpha: strokeAlpha });
  }

  private drawChemistryTethers(
    board: BoardState,
    elapsedSec: number,
    dtSec: number,
  ): void {
    this.chemistryLayer.clear();

    for (const [id, rem] of this.procFlashTimers.entries()) {
      const next = rem - dtSec;
      if (next <= 0) {
        this.procFlashTimers.delete(id);
      } else {
        this.procFlashTimers.set(id, next);
      }
    }

    // Active placed Chemistry tethers
    for (const link of board.chemistryLinks) {
      const a = board.towers.find((t) => t.id === link.towerAId);
      const b = board.towers.find((t) => t.id === link.towerBId);
      if (!a || !b) continue;

      const pA = gridToIso(a.gx, a.gy, IDENTITY_CAMERA);
      const pB = gridToIso(b.gx, b.gy, IDENTITY_CAMERA);
      const active = isChemistryLinkActive(board, link);
      const flash = this.procFlashTimers.get(link.id) ?? 0;
      const def = getChemistryDefinition(link.kind);
      const baseColor = Number.parseInt(def.accentHex.slice(1), 16);

      if (!active) {
        drawDashedLine(
          this.chemistryLayer,
          pA.x,
          pA.y - 6,
          pB.x,
          pB.y - 6,
          5,
          5,
          elapsedSec * 10,
        );
        this.chemistryLayer.stroke({ width: 1.2, color: 0x46506b, alpha: 0.45 });
        continue;
      }

      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 4.5);
      const alpha = flash > 0 ? 0.95 : 0.45 + 0.25 * pulse;
      const width = flash > 0 ? 3.5 : link.hasConduit ? 2.4 : 1.8;

      this.chemistryLayer
        .moveTo(pA.x, pA.y - 6)
        .lineTo(pB.x, pB.y - 6)
        .stroke({
          width,
          color: flash > 0 ? PALETTE.conduitCyan : baseColor,
          alpha,
        });

      const mx = (pA.x + pB.x) * 0.5;
      const my = (pA.y + pB.y) * 0.5 - 6;
      this.chemistryLayer
        .circle(mx, my, flash > 0 ? 4.5 : 2.6)
        .fill({ color: link.hasConduit ? PALETTE.conduitCyan : baseColor, alpha });
    }

    // Sovereign Rift Evo permanent purple tether
    for (const tower of board.towers) {
      if (tower.type !== 'HEX_CONDUIT' || !tower.evolved) continue;
      const allyId = getSovereignAllyId(board, tower);
      if (!allyId) continue;
      const ally = board.towers.find((t) => t.id === allyId);
      if (!ally) continue;

      const pA = gridToIso(tower.gx, tower.gy, IDENTITY_CAMERA);
      const pB = gridToIso(ally.gx, ally.gy, IDENTITY_CAMERA);
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 7.5);
      this.chemistryLayer
        .moveTo(pA.x, pA.y - 26)
        .lineTo(pB.x, pB.y - 18)
        .stroke({ width: 2.6, color: PALETTE.conduitViolet, alpha: 0.65 + 0.3 * pulse });
      this.chemistryLayer
        .moveTo(pA.x, pA.y - 26)
        .lineTo(pB.x, pB.y - 18)
        .stroke({ width: 1.0, color: PALETTE.stalkerEyes, alpha: 0.85 });
    }

    // Pre-placement Chemistry preview lines + label
    if (this.buildPreviewType && this.hovered) {
      const valid = canPlaceTower(
        board,
        this.map,
        this.buildPreviewType,
        this.hovered.x,
        this.hovered.y,
      );
      if (valid) {
        const previews = previewChemistryAt(
          board,
          this.map,
          this.buildPreviewType,
          this.hovered.x,
          this.hovered.y,
        );
        if (previews.length > 0) {
          const origin = gridToIso(this.hovered.x, this.hovered.y, IDENTITY_CAMERA);
          for (const prev of previews) {
            const partnerIso = gridToIso(
              prev.partnerGx,
              prev.partnerGy,
              IDENTITY_CAMERA,
            );
            drawDashedLine(
              this.chemistryLayer,
              origin.x,
              origin.y - 8,
              partnerIso.x,
              partnerIso.y - 8,
              6,
              4,
              elapsedSec * 28,
            );
            this.chemistryLayer.stroke({
              width: 2.2,
              color: PALETTE.conduitCyan,
              alpha: 0.9,
            });
          }

          const uniqueNames = Array.from(
            new Set(
              previews.map(
                (p) => `+ ${p.name.toUpperCase()}${p.hasConduit ? ' ★' : ''}`,
              ),
            ),
          );
          this.previewLabelText.text = uniqueNames.join(' · ');
          this.previewLabelText.position.set(origin.x, origin.y - 44);
          this.previewLabelText.visible = true;
          return;
        }
      }
    }

    this.previewLabelText.visible = false;
  }

  private drawRangeAndPreview(board: BoardState, elapsedSec: number): void {
    this.rangeOverlayLayer.clear();

    // Power Target Preview
    if (this.powerTargetMode === 'RIFT_SHACKLE' && this.pointerGrid) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 6);
      this.drawIsoRangeEllipse(
        this.rangeOverlayLayer,
        this.pointerGrid.gx,
        this.pointerGrid.gy,
        RIFT_SHACKLE_RADIUS,
        PALETTE.conduitViolet,
        0.14 + 0.06 * pulse,
        0.85,
      );
    } else if (this.powerTargetMode === 'OVER_VEX') {
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 7);
      for (const tower of board.towers) {
        if (!isTowerEligibleForOverVex(tower)) continue;
        const center = gridToIso(tower.gx, tower.gy, IDENTITY_CAMERA);
        this.rangeOverlayLayer
          .poly(tileDiamondPoints(center.x, center.y, 0.96))
          .fill({ color: PALETTE.skitterOrange, alpha: 0.14 + 0.1 * pulse })
          .stroke({ width: 2.4, color: PALETTE.skitterOrange, alpha: 0.95 });
      }
    }

    // Selected placed tower range
    if (this.selectedTowerId) {
      const selected = board.towers.find((t) => t.id === this.selectedTowerId);
      if (selected) {
        const accent = getTowerAccentColor(selected.type);
        const center = gridToIso(selected.gx, selected.gy, IDENTITY_CAMERA);

        this.rangeOverlayLayer
          .poly(tileDiamondPoints(center.x, center.y, 0.96))
          .stroke({ width: 2.4, color: accent, alpha: 0.95 });

        this.drawIsoRangeEllipse(
          this.rangeOverlayLayer,
          selected.gx,
          selected.gy,
          getEffectiveTowerRange(selected),
          accent,
          0.08,
          0.65,
        );
      }
    }

    // Build preview ghost + range ellipse on hover
    if (this.buildPreviewType && this.hovered) {
      const def = TOWER_DEFINITIONS[this.buildPreviewType];
      const valid = canPlaceTower(
        board,
        this.map,
        this.buildPreviewType,
        this.hovered.x,
        this.hovered.y,
      );
      const color = valid ? PALETTE.hoverValid : PALETTE.hoverInvalid;
      const center = gridToIso(this.hovered.x, this.hovered.y, IDENTITY_CAMERA);

      this.drawIsoRangeEllipse(
        this.rangeOverlayLayer,
        this.hovered.x,
        this.hovered.y,
        def.range,
        color,
        0.09,
        0.75,
      );

      this.previewGhostContainer.visible = true;
      this.previewGhostContainer.position.set(center.x, center.y);
      this.previewGhostContainer.zIndex =
        (this.hovered.x + this.hovered.y) * 1000 + 6;
      this.previewGhostGraphic.alpha = valid ? 0.62 : 0.36;
      this.previewGhostGraphic.tint = valid ? 0xffffff : 0xff6b6b;
    } else {
      this.previewGhostContainer.visible = false;
    }
  }

  private syncTowers(
    board: BoardState,
    elapsedSec: number,
    currentTick: number,
  ): void {
    const activeIds = new Set<string>();

    for (const tower of board.towers) {
      activeIds.add(tower.id);

      let visual = this.towerVisuals.get(tower.id);
      if (!visual) {
        visual = this.createTowerVisual(tower);
        this.towerVisuals.set(tower.id, visual);
        this.entityLayer.addChild(visual.root);
      }

      this.updateTowerVisual(visual, tower, elapsedSec, currentTick);
    }

    for (const [id, visual] of this.towerVisuals.entries()) {
      if (!activeIds.has(id)) {
        this.entityLayer.removeChild(visual.root);
        visual.root.destroy({ children: true });
        this.towerVisuals.delete(id);
      }
    }
  }

  private createTowerVisual(tower: TowerEntity): TowerVisual {
    const root = new Container();
    const base = new Graphics();
    const turret = new Graphics();
    const overlay = new Graphics();

    const iso = gridToIso(tower.gx, tower.gy, IDENTITY_CAMERA);
    root.position.set(iso.x, iso.y);
    root.zIndex = (tower.gx + tower.gy) * 1000 + 5;

    const accent = getTowerAccentColor(tower.type);
    base
      .poly(tileDiamondPoints(0, 0, 0.72))
      .fill({ color: 0x111520 })
      .stroke({
        width: 1.5,
        color: tower.onConduit ? PALETTE.conduitCyan : accent,
        alpha: tower.onConduit ? 0.9 : 0.55,
      });

    this.drawTowerSilhouette(turret, tower.type);

    root.addChild(base, turret, overlay);
    return { root, base, turret, overlay, type: tower.type };
  }

  private drawTowerSilhouette(g: Graphics, type: TowerTypeId): void {
    g.clear();

    switch (type) {
      case 'CINDER_SPIRE': {
        g.poly([-12, -2, -6, -24, 0, -28, 6, -24, 12, -2, 0, 5])
          .fill({ color: 0x1c2130 })
          .stroke({ width: 1.4, color: 0x3b445e });
        g.poly([-12, -2, -6, -24, 0, -28, 0, 5]).fill({ color: 0x131722 });
        g.poly([0, -39, 8, -26, 0, -20, -8, -26])
          .fill({ color: PALETTE.skitterOrange })
          .stroke({ width: 1.4, color: PALETTE.skitterCore });
        g.poly([0, -33, 3.5, -26, 0, -22, -3.5, -26]).fill({
          color: PALETTE.skitterCore,
        });
        break;
      }

      case 'TAR_CENSER': {
        g.poly([-14, -4, -10, -16, 10, -16, 14, -4, 0, 4])
          .fill({ color: 0x262c3a })
          .stroke({ width: 1.4, color: PALETTE.tarLight });
        g.poly([-14, -4, -10, -16, 0, -13, 0, 4]).fill({ color: 0x181c26 });
        g.ellipse(0, -16, 11, 5.5)
          .fill({ color: PALETTE.tarSlate })
          .stroke({ width: 1.4, color: PALETTE.tarLight });
        g.circle(-3, -16, 2.2).fill({ color: PALETTE.tarLight });
        g.circle(4, -15, 1.6).fill({ color: PALETTE.tarLight });
        break;
      }

      case 'SHARD_RAIL': {
        g.poly([-11, 0, -8, -32, -2, -36, -3, -2]).fill({ color: 0x161c28 });
        g.poly([11, 0, 8, -32, 2, -36, 3, -2]).fill({ color: 0x242d40 });
        g.poly([-11, 0, -8, -32, -2, -36, -3, -2]).stroke({
          width: 1.3,
          color: PALETTE.conduitCyan,
          alpha: 0.7,
        });
        g.poly([11, 0, 8, -32, 2, -36, 3, -2]).stroke({
          width: 1.3,
          color: PALETTE.conduitCyan,
          alpha: 0.7,
        });
        g.rect(-1.8, -32, 3.6, 26).fill({ color: PALETTE.conduitCyan });
        g.circle(0, -26, 3.5).fill({ color: 0xe6fffb });
        break;
      }

      case 'LANTERN_WARD': {
        g.poly([-7, 0, -4, -22, 4, -22, 7, 0, 0, 4])
          .fill({ color: 0x1b2330 })
          .stroke({ width: 1.3, color: PALETTE.lanternMint, alpha: 0.75 });
        g.poly([0, -38, 9, -27, 0, -16, -9, -27])
          .fill({ color: PALETTE.lanternMint, alpha: 0.88 })
          .stroke({ width: 1.5, color: 0xffffff });
        g.poly([0, -32, 4, -27, 0, -22, -4, -27]).fill({ color: 0xffffff });
        break;
      }

      case 'BONE_REAPER': {
        g.poly([-11, 0, -6, -16, 6, -16, 11, 0, 0, 5])
          .fill({ color: 0x22161c })
          .stroke({ width: 1.4, color: PALETTE.bruteCrimson });
        g.poly([-16, -24, -4, -18, 12, -6, 0, -13])
          .fill({ color: PALETTE.bruteCrimson })
          .stroke({ width: 1.2, color: 0xffa8a3 });
        g.poly([16, -24, 4, -18, -12, -6, 0, -13])
          .fill({ color: 0xc92a22 })
          .stroke({ width: 1.2, color: 0xffa8a3 });
        g.circle(0, -15, 3.5).fill({ color: 0xffd8d6 });
        break;
      }

      case 'HEX_CONDUIT': {
        g.poly([-10, 0, -5, -28, 0, -32, 5, -28, 10, 0, 0, 5])
          .fill({ color: 0x211936 })
          .stroke({ width: 1.4, color: PALETTE.conduitViolet });
        g.poly([-10, 0, -5, -28, 0, -32, 0, 5]).fill({ color: 0x161124 });
        g.poly([0, -42, 7, -33, 0, -24, -7, -33])
          .fill({ color: PALETTE.conduitViolet })
          .stroke({ width: 1.4, color: PALETTE.stalkerEyes });
        g.circle(0, -33, 2.5).fill({ color: PALETTE.stalkerEyes });
        break;
      }
    }
  }

  private updateTowerVisual(
    visual: TowerVisual,
    tower: TowerEntity,
    elapsedSec: number,
    currentTick: number,
  ): void {
    const ticksSinceFire = currentTick - tower.lastFiredTick;
    if (ticksSinceFire >= 0 && ticksSinceFire <= 5) {
      const kick = Math.sin((ticksSinceFire / 5) * Math.PI) * 3.5;
      visual.turret.position.set(0, -kick);
    } else {
      visual.turret.position.set(0, 0);
    }

    visual.overlay.clear();

    if (tower.disabledTicks > 0) {
      visual.turret.alpha = 0.42;
      const pulse = 0.55 + 0.45 * Math.sin(elapsedSec * 12);
      visual.overlay
        .poly(tileDiamondPoints(0, 0, 0.82))
        .stroke({ width: 2, color: PALETTE.bruteCrimson, alpha: pulse });
      visual.overlay
        .moveTo(-10, -28)
        .lineTo(10, -8)
        .moveTo(10, -28)
        .lineTo(-10, -8)
        .stroke({ width: 2.5, color: PALETTE.bruteCrimson, alpha: 0.95 });
      return;
    }

    if (tower.overheatTicks > 0) {
      visual.turret.alpha = 0.5;
      const ratio = tower.overheatTicks / OVERHEAT_DURATION_TICKS;
      visual.overlay
        .poly(tileDiamondPoints(0, 0, 0.84))
        .stroke({ width: 2, color: PALETTE.skitterOrange, alpha: 0.75 });
      visual.overlay
        .rect(-15, -45, 30, 4)
        .fill({ color: PALETTE.barBg, alpha: 0.9 })
        .stroke({ width: 1, color: PALETTE.tarSlate });
      visual.overlay
        .rect(-14, -44, 28 * ratio, 2)
        .fill({ color: PALETTE.skitterOrange });
      return;
    }

    visual.turret.alpha = 1.0;
    visual.turret.scale.set(tower.evolved ? 1.18 : 1.0);

    // Tier pips on plinth (Path A gold left, Path B cyan right)
    for (let i = 0; i < tower.pathA; i += 1) {
      visual.overlay
        .circle(-16 + i * 6, 4 + i * 3, 2.3)
        .fill({ color: PALETTE.titheGold })
        .stroke({ width: 0.8, color: 0x0d0f14 });
    }
    for (let i = 0; i < tower.pathB; i += 1) {
      visual.overlay
        .circle(16 - i * 6, 4 + i * 3, 2.3)
        .fill({ color: PALETTE.conduitCyan })
        .stroke({ width: 0.8, color: 0x0d0f14 });
    }

    // Evolved radiant crown/base aura or Evo-ready pulse
    const evoTarget = TOWER_UPGRADE_TREES[tower.type].evoTarget;
    if (tower.evolved) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 5.0);
      visual.overlay
        .poly(tileDiamondPoints(0, 0, 0.88))
        .stroke({
          width: 2.0,
          color: PALETTE.conduitViolet,
          alpha: 0.65 + 0.35 * pulse,
        });
      visual.overlay
        .poly([0, -47, 5, -42, 0, -37, -5, -42])
        .fill({ color: PALETTE.conduitCyan, alpha: 0.85 })
        .stroke({ width: 1.0, color: 0xffffff });
    } else if (tower.evoProgress >= evoTarget) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 6.5);
      visual.overlay
        .poly(tileDiamondPoints(0, 0, 0.86))
        .stroke({
          width: 2.0,
          color: PALETTE.conduitCyan,
          alpha: 0.45 + 0.55 * pulse,
        });
    }

    if (tower.overVexTicks > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 16);
      visual.overlay
        .poly(tileDiamondPoints(0, 0, 0.9))
        .fill({ color: PALETTE.conduitViolet, alpha: 0.14 + 0.12 * pulse })
        .stroke({ width: 2.2, color: PALETTE.skitterOrange, alpha: 0.8 + 0.2 * pulse });
      visual.overlay
        .ellipse(0, -18, 16, 9)
        .stroke({ width: 1.8, color: PALETTE.conduitViolet, alpha: 0.7 + 0.3 * pulse });
    } else if (tower.type === 'LANTERN_WARD') {
      const pulse = 0.4 + 0.3 * Math.sin(elapsedSec * 2.8);
      visual.overlay.ellipse(0, 0, 26, 13).stroke({
        width: 1.2,
        color: PALETTE.lanternMint,
        alpha: pulse,
      });
    }
  }

  private drawVfxAndProjectiles(
    board: BoardState,
    alpha: number,
    dtSec: number,
  ): void {
    this.vfxLayer.clear();

    for (const proj of board.projectiles) {
      const ix = proj.prevX + (proj.x - proj.prevX) * alpha;
      const iy = proj.prevY + (proj.y - proj.prevY) * alpha;
      const iso = gridToIso(ix, iy, IDENTITY_CAMERA);
      const yLift = -12;

      if (proj.kind === 'SPLASH') {
        const isTar = proj.towerType === 'TAR_CENSER';
        const outer = isTar ? PALETTE.tarSlate : PALETTE.skitterOrange;
        const inner = isTar ? PALETTE.tarLight : PALETTE.skitterCore;
        this.vfxLayer
          .circle(iso.x, iso.y + yLift, isTar ? 6.5 : 5.8)
          .fill({ color: outer, alpha: 0.95 })
          .stroke({ width: 1.5, color: inner });
        this.vfxLayer.circle(iso.x, iso.y + yLift, 2.5).fill({ color: inner });
      } else {
        const prevIso = gridToIso(proj.prevX, proj.prevY, IDENTITY_CAMERA);
        const dx = iso.x - prevIso.x;
        const dy = iso.y - prevIso.y;
        const len = Math.hypot(dx, dy) || 1;
        const tx = iso.x - (dx / len) * 14;
        const ty = iso.y - (dy / len) * 14;

        this.vfxLayer
          .moveTo(tx, ty + yLift)
          .lineTo(iso.x, iso.y + yLift)
          .stroke({ width: 3.4, color: PALETTE.conduitCyan, alpha: 0.95 });
        this.vfxLayer
          .circle(iso.x, iso.y + yLift, 3.0)
          .fill({ color: 0xffffff });
      }
    }

    for (let i = this.activeVfx.length - 1; i >= 0; i -= 1) {
      const fx = this.activeVfx[i]!;
      fx.age += dtSec;
      if (fx.age >= fx.duration) {
        this.activeVfx.splice(i, 1);
        continue;
      }

      const t = fx.age / fx.duration;
      const fade = 1 - t;

      switch (fx.kind) {
        case 'BEAM': {
          const a = gridToIso(fx.origin.x, fx.origin.y, IDENTITY_CAMERA);
          const b = gridToIso(fx.target.x, fx.target.y, IDENTITY_CAMERA);
          this.vfxLayer
            .moveTo(a.x, a.y - 24)
            .lineTo(b.x, b.y - 11)
            .stroke({ width: 3.0 * fade + 1, color: fx.color, alpha: 0.85 * fade });
          this.vfxLayer
            .moveTo(a.x, a.y - 24)
            .lineTo(b.x, b.y - 11)
            .stroke({ width: 1.2, color: 0xffffff, alpha: fade });
          break;
        }

        case 'PIERCE_TRAIL': {
          const a = gridToIso(fx.origin.x, fx.origin.y, IDENTITY_CAMERA);
          const b = gridToIso(fx.target.x, fx.target.y, IDENTITY_CAMERA);
          this.vfxLayer
            .moveTo(a.x, a.y - 22)
            .lineTo(b.x, b.y - 12)
            .stroke({ width: 1.8, color: fx.color, alpha: 0.65 * fade });
          break;
        }

        case 'SPLASH': {
          const c = gridToIso(fx.x, fx.y, IDENTITY_CAMERA);
          const rx = fx.radius * HALF_W * Math.SQRT2 * (0.45 + 0.55 * t);
          const ry = fx.radius * HALF_H * Math.SQRT2 * (0.45 + 0.55 * t);
          this.vfxLayer
            .ellipse(c.x, c.y + PATH_RECESS, rx, ry)
            .fill({ color: fx.color, alpha: 0.22 * fade })
            .stroke({ width: 2.2, color: fx.color, alpha: 0.9 * fade });
          break;
        }

        case 'CLEAVE': {
          const c = gridToIso(fx.origin.x, fx.origin.y, IDENTITY_CAMERA);
          const rx = fx.radius * HALF_W * Math.SQRT2 * (0.55 + 0.45 * t);
          const ry = fx.radius * HALF_H * Math.SQRT2 * (0.55 + 0.45 * t);
          this.vfxLayer
            .ellipse(c.x, c.y - 10, rx, ry)
            .fill({ color: PALETTE.bruteCrimson, alpha: 0.14 * fade })
            .stroke({ width: 3.2 * fade + 1, color: PALETTE.bruteCrimson, alpha: 0.95 * fade });
          break;
        }

        case 'CHAIN': {
          const pts: IsoPoint[] = [
            (() => {
              const o = gridToIso(fx.origin.x, fx.origin.y, IDENTITY_CAMERA);
              return { x: o.x, y: o.y + getTowerMuzzleYOffset('HEX_CONDUIT') };
            })(),
            ...fx.points.map((p) => {
              const iso = gridToIso(p.x, p.y, IDENTITY_CAMERA);
              return { x: iso.x, y: iso.y - 12 };
            }),
          ];

          for (let j = 0; j < pts.length - 1; j += 1) {
            const p0 = pts[j]!;
            const p1 = pts[j + 1]!;
            const mx = (p0.x + p1.x) * 0.5 + (j % 2 === 0 ? 7 : -7);
            const my = (p0.y + p1.y) * 0.5 - 8;

            this.vfxLayer
              .moveTo(p0.x, p0.y)
              .lineTo(mx, my)
              .lineTo(p1.x, p1.y)
              .stroke({
                width: 3.4 * fade + 0.8,
                color: fx.color,
                alpha: 0.95 * fade,
              });
            this.vfxLayer
              .moveTo(p0.x, p0.y)
              .lineTo(mx, my)
              .lineTo(p1.x, p1.y)
              .stroke({ width: 1.3, color: PALETTE.stalkerEyes, alpha: fade });
          }
          break;
        }

        case 'CATACLYSM_PILLAR': {
          for (const pt of fx.points) {
            const c = gridToIso(pt.x, pt.y, IDENTITY_CAMERA);
            this.vfxLayer
              .moveTo(c.x, c.y + PATH_RECESS)
              .lineTo(c.x, c.y - 95)
              .stroke({
                width: 6 * fade + 1,
                color: PALETTE.conduitViolet,
                alpha: 0.85 * fade,
              });
            this.vfxLayer
              .moveTo(c.x, c.y + PATH_RECESS)
              .lineTo(c.x, c.y - 95)
              .stroke({ width: 2, color: PALETTE.conduitCyan, alpha: fade });
            this.vfxLayer
              .ellipse(c.x, c.y + PATH_RECESS, 22 * (0.6 + 0.6 * t), 11 * (0.6 + 0.6 * t))
              .stroke({ width: 2, color: PALETTE.conduitCyan, alpha: fade });
          }
          break;
        }
      }
    }
  }

  private buildStaticArena(): void {
    this.underShadowLayer.clear();
    this.terrainLayer.clear();

    const n = gridToIso(-0.5, -0.5, IDENTITY_CAMERA);
    const e = gridToIso(this.map.cols - 0.5, -0.5, IDENTITY_CAMERA);
    const s = gridToIso(this.map.cols - 0.5, this.map.rows - 0.5, IDENTITY_CAMERA);
    const w = gridToIso(-0.5, this.map.rows - 0.5, IDENTITY_CAMERA);
    const shadowOffset = TILE_DEPTH + 14;
    this.underShadowLayer
      .poly([
        n.x,
        n.y + shadowOffset,
        e.x,
        e.y + shadowOffset,
        s.x,
        s.y + shadowOffset,
        w.x,
        w.y + shadowOffset,
      ])
      .fill({ color: 0x050608, alpha: 0.65 });

    const pathDirectionMap = new Map<string, { dx: number; dy: number }>();
    for (let i = 0; i < this.map.pathTiles.length - 1; i += 1) {
      const curr = this.map.pathTiles[i]!;
      const next = this.map.pathTiles[i + 1]!;
      pathDirectionMap.set(`${curr.x},${curr.y}`, {
        dx: next.x - curr.x,
        dy: next.y - curr.y,
      });
    }

    const maxSum = this.map.cols - 1 + (this.map.rows - 1);
    for (let sum = 0; sum <= maxSum; sum += 1) {
      for (let y = 0; y < this.map.rows; y += 1) {
        const x = sum - y;
        if (x < 0 || x >= this.map.cols) continue;

        const center = gridToIso(x, y, IDENTITY_CAMERA);
        const type = getTileType(this.map, x, y);

        if (type === 'PATH') {
          drawIsoPrism(this.terrainLayer, center.x, center.y, PATH_RECESS, TILE_DEPTH, {
            top: PALETTE.pathTop,
            left: PALETTE.pathLeft,
            right: PALETTE.pathRight,
            border: PALETTE.pathBorder,
          });

          const dir = pathDirectionMap.get(`${x},${y}`);
          if (dir) {
            this.drawPathChevron(center.x, center.y + PATH_RECESS, dir.dx, dir.dy);
          }
        } else if (type === 'CONDUIT') {
          drawIsoPrism(this.terrainLayer, center.x, center.y, 0, TILE_DEPTH, {
            top: PALETTE.buildTop,
            left: PALETTE.buildLeft,
            right: PALETTE.buildRight,
            border: PALETTE.conduitViolet,
            borderAlpha: 0.75,
          });
          this.terrainLayer
            .poly(tileDiamondPoints(center.x, center.y, 0.68))
            .fill({ color: 0x121521 })
            .stroke({ width: 1.2, color: PALETTE.conduitCyan, alpha: 0.45 });
        } else {
          drawIsoPrism(this.terrainLayer, center.x, center.y, 0, TILE_DEPTH, {
            top: PALETTE.buildTop,
            left: PALETTE.buildLeft,
            right: PALETTE.buildRight,
            border: PALETTE.buildBorder,
          });

          if (type === 'BUILD') {
            this.terrainLayer
              .poly(tileDiamondPoints(center.x, center.y, 0.72))
              .stroke({ width: 1, color: 0x242a3a, alpha: 0.5 });
          }
        }

        if (type === 'BLOCKED') {
          this.createBlockedPillar(x, y, center);
        }
      }
    }
  }

  private drawPathChevron(cx: number, cy: number, dx: number, dy: number): void {
    const fwd = gridToIso(dx * 0.2, dy * 0.2, IDENTITY_CAMERA);
    const back = gridToIso(-dx * 0.14, -dy * 0.14, IDENTITY_CAMERA);
    const sideA = gridToIso(-dx * 0.14 + -dy * 0.14, -dy * 0.14 + dx * 0.14, IDENTITY_CAMERA);
    const sideB = gridToIso(-dx * 0.14 + dy * 0.14, -dy * 0.14 - dx * 0.14, IDENTITY_CAMERA);

    this.terrainLayer
      .poly([
        cx + sideA.x,
        cy + sideA.y,
        cx + fwd.x,
        cy + fwd.y,
        cx + sideB.x,
        cy + sideB.y,
      ])
      .stroke({ width: 1.5, color: PALETTE.pathChevron, alpha: 0.65 });

    this.terrainLayer
      .circle(cx + back.x * 1.15, cy + back.y * 1.15, 1.5)
      .fill({ color: PALETTE.pathChevron, alpha: 0.4 });
  }

  private createBlockedPillar(gx: number, gy: number, center: IsoPoint): void {
    const pillar = new Graphics();
    drawIsoPrism(pillar, center.x, center.y, -PILLAR_HEIGHT, 0, {
      top: PALETTE.pillarTop,
      left: PALETTE.pillarLeft,
      right: PALETTE.pillarRight,
      border: PALETTE.pillarTrim,
    });

    pillar
      .poly(tileDiamondPoints(center.x, center.y - PILLAR_HEIGHT, 0.48))
      .fill({ color: 0x141822 })
      .stroke({ width: 1.2, color: PALETTE.pillarTrim, alpha: 0.8 });

    pillar.zIndex = (gx + gy) * 1000;
    this.entityLayer.addChild(pillar);
  }

  private drawDynamicConduits(elapsedSec: number): void {
    this.conduitPulseLayer.clear();
    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 3.2);

    for (let i = 0; i < this.map.conduits.length; i += 1) {
      const pt = this.map.conduits[i]!;
      const center = gridToIso(pt.x, pt.y, IDENTITY_CAMERA);
      const phase = 0.5 + 0.5 * Math.sin(elapsedSec * 3.2 + i * Math.PI * 0.5);

      this.conduitPulseLayer
        .poly(tileDiamondPoints(center.x, center.y, 0.68))
        .stroke({
          width: 2,
          color: PALETTE.conduitViolet,
          alpha: 0.45 + 0.4 * phase,
        });

      this.conduitPulseLayer
        .poly(tileDiamondPoints(center.x, center.y, 0.36 + 0.05 * pulse))
        .fill({ color: PALETTE.conduitCyan, alpha: 0.14 + 0.18 * phase })
        .stroke({
          width: 1.8,
          color: PALETTE.conduitCyan,
          alpha: 0.65 + 0.35 * phase,
        });

      this.conduitPulseLayer
        .circle(center.x, center.y, 3.2 + phase * 1.1)
        .fill({ color: PALETTE.conduitCyan, alpha: 0.9 });
    }
  }

  private drawDynamicPortals(elapsedSec: number): void {
    this.portalLayer.clear();
    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 4.0);

    const spawn = gridToIso(this.map.spawn.x, this.map.spawn.y, IDENTITY_CAMERA);
    const spawnY = spawn.y + PATH_RECESS;
    this.portalLayer
      .poly(tileDiamondPoints(spawn.x, spawnY, 0.72))
      .fill({ color: PALETTE.spawn, alpha: 0.14 + 0.12 * pulse })
      .stroke({ width: 2.2, color: PALETTE.spawn, alpha: 0.75 + 0.25 * pulse });
    this.portalLayer
      .poly(tileDiamondPoints(spawn.x, spawnY, 0.34))
      .fill({ color: PALETTE.spawn, alpha: 0.45 + 0.3 * pulse });

    const exit = gridToIso(this.map.exit.x, this.map.exit.y, IDENTITY_CAMERA);
    const exitY = exit.y + PATH_RECESS;
    this.portalLayer
      .poly(tileDiamondPoints(exit.x, exitY, 0.72))
      .fill({ color: PALETTE.exit, alpha: 0.14 + 0.12 * pulse })
      .stroke({ width: 2.2, color: PALETTE.exit, alpha: 0.75 + 0.25 * pulse });
    this.portalLayer
      .poly(tileDiamondPoints(exit.x, exitY, 0.34))
      .fill({ color: PALETTE.exit, alpha: 0.45 + 0.3 * pulse });
  }

  private redrawHover(): void {
    this.hoverTerrainLayer.clear();
    this.hoverElevatedLayer.clear();
    if (!this.hovered) return;

    const { x, y, tileType } = this.hovered;
    const center = gridToIso(x, y, IDENTITY_CAMERA);
    const isBuildable = tileType === 'BUILD' || tileType === 'CONDUIT';
    const color = isBuildable ? PALETTE.hoverValid : PALETTE.hoverInvalid;

    if (tileType === 'BLOCKED') {
      const topY = center.y - PILLAR_HEIGHT;
      this.hoverElevatedLayer
        .poly(tileDiamondPoints(center.x, topY, 0.96))
        .fill({ color, alpha: 0.15 })
        .stroke({ width: 2.2, color, alpha: 0.95 });
      return;
    }

    const yOffset = tileType === 'PATH' ? PATH_RECESS : 0;
    this.hoverTerrainLayer
      .poly(tileDiamondPoints(center.x, center.y + yOffset, 0.96))
      .fill({ color, alpha: isBuildable ? 0.16 : 0.14 })
      .stroke({ width: 2.2, color, alpha: 0.95 });

    if (isBuildable) {
      this.hoverTerrainLayer
        .poly(tileDiamondPoints(center.x, center.y + yOffset, 0.56))
        .stroke({ width: 1.2, color, alpha: 0.55 });
    }
  }

  private syncEnemies(
    board: BoardState,
    alpha: number,
    elapsedSec: number,
    currentTick: number,
  ): void {
    const activeIds = new Set<string>();

    for (const enemy of board.enemies) {
      activeIds.add(enemy.id);

      let visual = this.enemyVisuals.get(enemy.id);
      if (!visual) {
        visual = this.createEnemyVisual(enemy);
        this.enemyVisuals.set(enemy.id, visual);
        this.entityLayer.addChild(visual.root);
      }

      this.updateEnemyVisual(visual, enemy, alpha, elapsedSec, currentTick);
    }

    for (const [id, visual] of this.enemyVisuals.entries()) {
      if (!activeIds.has(id)) {
        this.entityLayer.removeChild(visual.root);
        visual.root.destroy({ children: true });
        this.enemyVisuals.delete(id);
      }
    }
  }

  private createEnemyVisual(enemy: EnemyEntity): EnemyVisual {
    const root = new Container();
    const shadow = new Graphics();
    const body = new Graphics();
    const overlay = new Graphics();
    const bars = new Graphics();

    const shadowRx = enemy.isBoss ? 22 : enemy.type === 'CINDER_BRUTE' ? 15 : 11;
    const shadowRy = shadowRx * 0.5;
    shadow.ellipse(0, 2, shadowRx, shadowRy).fill({ color: 0x050609, alpha: 0.72 });

    this.drawEnemySilhouette(body, enemy.type);

    root.addChild(shadow, body, overlay, bars);

    return {
      root,
      shadow,
      body,
      overlay,
      bars,
      type: enemy.type,
      lastHp: -1,
      lastShield: -1,
      lastCloaked: !enemy.cloaked,
      lastEnraged: !enemy.enraged,
      lastFlash: false,
    };
  }

  private drawEnemySilhouette(g: Graphics, type: EnemyTypeId): void {
    g.clear();

    switch (type) {
      case 'ASH_SKITTER': {
        g.poly([0, -22, 9, -5, 0, -2, -9, -5]).fill({ color: PALETTE.skitterOrange });
        g.poly([0, -22, 0, -2, -9, -5]).fill({ color: 0xd96b00 });
        g.poly([0, -22, 9, -5, 0, -2, -9, -5]).stroke({
          width: 1.4,
          color: PALETTE.skitterCore,
        });
        g.poly([0, -16, 3.5, -7, 0, -5, -3.5, -7]).fill({ color: PALETTE.skitterCore });
        break;
      }

      case 'IRON_HUSK': {
        g.poly([-12, -22, 0, -27, 12, -22, 0, -17])
          .fill({ color: PALETTE.huskHighlight })
          .stroke({ width: 1.3, color: PALETTE.huskTrim });
        g.poly([-12, -22, 0, -17, 0, -2, -12, -7])
          .fill({ color: PALETTE.huskTrim })
          .stroke({ width: 1.1, color: 0x2a3140 });
        g.poly([0, -17, 12, -22, 12, -7, 0, -2])
          .fill({ color: PALETTE.huskSteel })
          .stroke({ width: 1.1, color: 0x2a3140 });
        g.poly([-4, -15, 4, -15, 4, -6, -4, -6]).stroke({
          width: 1.4,
          color: PALETTE.huskHighlight,
          alpha: 0.75,
        });
        break;
      }

      case 'AEGIS_WRAITH': {
        g.poly([0, -30, 10, -16, 0, -4, -10, -16]).fill({ color: PALETTE.wraithCyan });
        g.poly([0, -30, 0, -4, -10, -16]).fill({ color: 0x00a896 });
        g.poly([0, -30, 10, -16, 0, -4, -10, -16]).stroke({
          width: 1.5,
          color: 0xb8fff4,
        });
        g.poly([0, -21, 4, -16, 0, -11, -4, -16]).fill({ color: 0xe6fffb });
        break;
      }

      case 'VEIL_STALKER': {
        g.poly([0, -27, 8, -15, 11, -3, 3, -8, 0, -2, -3, -8, -11, -3, -8, -15])
          .fill({ color: PALETTE.stalkerViolet })
          .stroke({ width: 1.4, color: PALETTE.stalkerEyes });
        g.poly([0, -27, 0, -2, -3, -8, -11, -3, -8, -15]).fill({ color: 0x6a25a8 });
        break;
      }

      case 'CINDER_BRUTE': {
        g.poly([-11, -24, -17, -34, -6, -27]).fill({ color: 0xff9500 });
        g.poly([11, -24, 17, -34, 6, -27]).fill({ color: 0xff9500 });
        g.poly([0, -31, 14, -22, 13, -6, 0, -1, -13, -6, -14, -22])
          .fill({ color: PALETTE.bruteCrimson })
          .stroke({ width: 1.6, color: 0xff8a80 });
        g.poly([0, -31, 0, -1, -13, -6, -14, -22]).fill({ color: 0xb81d17 });
        g.poly([0, -22, 7, -16, 0, -8, -7, -16]).fill({ color: PALETTE.brutePlate });
        break;
      }

      case 'TITHE_WISP': {
        g.poly([0, -21, 7, -13, 0, -5, -7, -13])
          .fill({ color: PALETTE.titheGold })
          .stroke({ width: 1.3, color: PALETTE.conduitViolet });
        g.circle(0, -13, 2.5).fill({ color: 0xfff3d6 });
        break;
      }

      case 'GILDED_HUSK': {
        g.poly([-20, -36, 0, -45, 20, -36, 0, -27])
          .fill({ color: PALETTE.titheGold })
          .stroke({ width: 1.8, color: 0xffe4b5 });
        g.poly([-20, -36, 0, -27, 0, -3, -20, -12])
          .fill({ color: 0x1a1e29 })
          .stroke({ width: 1.5, color: PALETTE.titheGold });
        g.poly([0, -27, 20, -36, 20, -12, 0, -3])
          .fill({ color: 0x2b2319 })
          .stroke({ width: 1.5, color: PALETTE.titheGold });
        g.poly([0, -25, 7, -17, 0, -9, -7, -17]).fill({ color: PALETTE.titheGold });
        break;
      }

      case 'VEXED_WARDEN': {
        g.poly([-16, -40, -22, -56, -8, -44]).fill({ color: PALETTE.conduitViolet });
        g.poly([16, -40, 22, -56, 8, -44]).fill({ color: PALETTE.conduitViolet });
        g.poly([0, -46, 5, -60, -5, -60]).fill({ color: PALETTE.bruteCrimson });
        g.poly([0, -52, 22, -34, 18, -8, 0, -2, -18, -8, -22, -34])
          .fill({ color: PALETTE.bruteCrimson })
          .stroke({ width: 2, color: PALETTE.conduitViolet });
        g.poly([0, -52, 0, -2, -18, -8, -22, -34]).fill({ color: 0x6b1116 });
        g.poly([0, -36, 9, -24, 0, -12, -9, -24])
          .fill({ color: PALETTE.conduitViolet })
          .stroke({ width: 1.4, color: PALETTE.wraithCyan });
        break;
      }
    }
  }

  private updateEnemyVisual(
    visual: EnemyVisual,
    enemy: EnemyEntity,
    alpha: number,
    elapsedSec: number,
    currentTick: number,
  ): void {
    const interpX = enemy.prevX + (enemy.x - enemy.prevX) * alpha;
    const interpY = enemy.prevY + (enemy.y - enemy.prevY) * alpha;
    const iso = gridToIso(interpX, interpY, IDENTITY_CAMERA);

    const floatOffset =
      enemy.type === 'AEGIS_WRAITH' || enemy.type === 'TITHE_WISP'
        ? Math.sin(elapsedSec * 5.2 + enemy.distanceTraveled) * 2.5
        : 0;

    visual.root.position.set(iso.x, iso.y + PATH_RECESS + floatOffset);
    visual.root.zIndex =
      Math.round((interpX + interpY) * 1000) + (enemy.isBoss ? 25 : 10);

    if (enemy.cloaked) {
      visual.body.alpha = enemy.revealedByTrueSight ? 0.85 : 0.32;
    } else {
      visual.body.alpha = 1.0;
    }

    const isFlashing =
      enemy.lastDamagedTick >= 0 && currentTick - enemy.lastDamagedTick <= 4;

    this.drawDynamicOverlay(visual.overlay, enemy, elapsedSec, isFlashing);

    if (
      visual.lastHp !== enemy.hp ||
      visual.lastShield !== enemy.shield ||
      visual.lastCloaked !== enemy.cloaked ||
      visual.lastEnraged !== enemy.enraged ||
      visual.lastFlash !== isFlashing
    ) {
      this.drawEnemyBars(visual.bars, enemy);
      visual.lastHp = enemy.hp;
      visual.lastShield = enemy.shield;
      visual.lastCloaked = enemy.cloaked;
      visual.lastEnraged = enemy.enraged;
      visual.lastFlash = isFlashing;
    }
  }

  private drawDynamicOverlay(
    g: Graphics,
    enemy: EnemyEntity,
    elapsedSec: number,
    isFlashing: boolean,
  ): void {
    g.clear();

    // VEXED electric-violet aura (#9D4EDD)
    if (enemy.vexedRemainingSec > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 9.0);
      const rx = enemy.isBoss ? 24 : 15;
      const ry = enemy.isBoss ? 12 : 8;
      g.ellipse(0, 0, rx, ry)
        .fill({ color: PALETTE.conduitViolet, alpha: 0.16 + 0.12 * pulse })
        .stroke({ width: 2, color: PALETTE.conduitViolet, alpha: 0.75 + 0.25 * pulse });
      // Small floating violet diamond sigil
      const ySig = getBodyCenterYOffset(enemy.type) - 10;
      g.poly([0, ySig - 4, 4, ySig, 0, ySig + 4, -4, ySig]).fill({
        color: PALETTE.stalkerEyes,
        alpha: 0.9,
      });
    }

    if (enemy.shackleRemainingSec > 0) {
      g.ellipse(0, 0, 17, 9).stroke({
        width: 1.5,
        color: PALETTE.conduitCyan,
        alpha: 0.85,
      });
    }

    if (enemy.stunRemainingSec > 0) {
      g.ellipse(0, -14, 15, 18).stroke({
        width: 2.0,
        color: PALETTE.conduitCyan,
        alpha: 0.9,
      });
    }

    if (enemy.type === 'VEIL_STALKER') {
      g.circle(-3, -18, 1.7).fill({ color: PALETTE.stalkerEyes });
      g.circle(3, -18, 1.7).fill({ color: PALETTE.stalkerEyes });

      if (enemy.cloaked && enemy.revealedByTrueSight) {
        g.ellipse(0, -14, 13, 15).stroke({
          width: 1.5,
          color: PALETTE.lanternMint,
          alpha: 0.85,
        });
      }
    }

    if (enemy.type === 'AEGIS_WRAITH' && enemy.shield > 0) {
      const pulse = 0.55 + 0.35 * Math.sin(elapsedSec * 5.0);
      g.ellipse(0, -16, 15, 19).stroke({
        width: 1.8,
        color: PALETTE.wraithCyan,
        alpha: pulse,
      });
    }

    if (enemy.drenchedRemainingSec > 0) {
      g.ellipse(0, 0, 12, 6).stroke({
        width: 1.6,
        color: PALETTE.tarSlate,
        alpha: 0.85,
      });
    }

    if (enemy.scorchRemainingSec > 0) {
      const flicker = 0.5 + 0.5 * Math.sin(elapsedSec * 16 + enemy.distanceTraveled * 5);
      g.circle(-5, -18 - flicker * 4, 2.0).fill({
        color: PALETTE.skitterOrange,
        alpha: 0.9,
      });
      g.circle(5, -14 - (1 - flicker) * 5, 1.8).fill({
        color: PALETTE.skitterCore,
        alpha: 0.85,
      });
    }

    if (enemy.hellfireRemainingSec > 0) {
      const flicker = 0.5 + 0.5 * Math.sin(elapsedSec * 20 + enemy.distanceTraveled * 4);
      g.circle(-6, -16 - flicker * 6, 2.8).fill({
        color: PALETTE.bruteCrimson,
        alpha: 0.9,
      });
      g.circle(0, -22 - (1 - flicker) * 6, 2.6).fill({
        color: PALETTE.skitterOrange,
        alpha: 0.95,
      });
      g.circle(6, -15 - flicker * 5, 2.4).fill({
        color: PALETTE.skitterCore,
        alpha: 0.85,
      });
    }

    if (enemy.type === 'CINDER_BRUTE' && enemy.enraged) {
      const pulse = 0.45 + 0.45 * Math.sin(elapsedSec * 11.0);
      g.ellipse(0, -14, 18, 10).stroke({
        width: 2.2,
        color: PALETTE.bruteCrimson,
        alpha: 0.4 + 0.55 * pulse,
      });
      g.poly([0, -23, 8, -16, 0, -7, -8, -16]).fill({
        color: 0xff9500,
        alpha: 0.35 + 0.4 * pulse,
      });
    }

    if (enemy.type === 'GILDED_HUSK') {
      const angle = elapsedSec * 1.6;
      const pts: number[] = [];
      for (let i = 0; i < 6; i += 1) {
        const a = angle + (i * Math.PI) / 3;
        pts.push(Math.cos(a) * 24, -4 + Math.sin(a) * 11);
      }
      g.poly(pts).stroke({ width: 1.5, color: PALETTE.titheGold, alpha: 0.75 });
    }

    if (enemy.type === 'VEXED_WARDEN') {
      const a1 = elapsedSec * 1.2;
      const a2 = -elapsedSec * 1.8;
      const outer: number[] = [];
      const inner: number[] = [];
      for (let i = 0; i < 4; i += 1) {
        const t1 = a1 + (i * Math.PI) / 2;
        const t2 = a2 + (i * Math.PI) / 2;
        outer.push(Math.cos(t1) * 31, -5 + Math.sin(t1) * 14);
        inner.push(Math.cos(t2) * 22, -5 + Math.sin(t2) * 10);
      }
      g.poly(outer).stroke({ width: 1.8, color: PALETTE.bruteCrimson, alpha: 0.8 });
      g.poly(inner).stroke({ width: 1.6, color: PALETTE.conduitViolet, alpha: 0.85 });

      if (enemy.shield > 0) {
        const pulse = 0.5 + 0.35 * Math.sin(elapsedSec * 4.5);
        g.ellipse(0, -28, 28, 32).stroke({
          width: 2.0,
          color: PALETTE.wraithCyan,
          alpha: pulse,
        });
      }
    }

    if (isFlashing) {
      const r = enemy.isBoss ? 18 : 10;
      g.circle(0, getBodyCenterYOffset(enemy.type), r).fill({
        color: 0xffffff,
        alpha: 0.28,
      });
    }
  }

  private drawEnemyBars(g: Graphics, enemy: EnemyEntity): void {
    g.clear();

    const width = enemy.isBoss ? 52 : 28;
    const height = enemy.isBoss ? 5 : 3.5;
    const x0 = -width * 0.5;
    const baseY =
      enemy.type === 'VEXED_WARDEN'
        ? -68
        : enemy.type === 'GILDED_HUSK'
          ? -53
          : enemy.type === 'CINDER_BRUTE'
            ? -41
            : enemy.type === 'AEGIS_WRAITH'
              ? -38
              : -33;

    const hpRatio = Math.max(0, Math.min(1, enemy.hp / enemy.maxHp));

    g.rect(x0 - 1, baseY - 1, width + 2, height + 2)
      .fill({ color: PALETTE.barBg, alpha: 0.9 })
      .stroke({ width: 1, color: PALETTE.barBorder });

    if (hpRatio > 0) {
      g.rect(x0, baseY, width * hpRatio, height).fill({ color: PALETTE.hpBarFill });
    }

    if (enemy.maxShield > 0) {
      const shieldRatio = Math.max(0, Math.min(1, enemy.shield / enemy.maxShield));
      const shieldY = baseY - (height + 3);
      g.rect(x0 - 1, shieldY - 1, width + 2, height + 2)
        .fill({ color: PALETTE.barBg, alpha: 0.9 })
        .stroke({ width: 1, color: PALETTE.barBorder });
      if (shieldRatio > 0) {
        g.rect(x0, shieldY, width * shieldRatio, height).fill({
          color: PALETTE.shieldBarFill,
        });
      }
    }
  }
}
