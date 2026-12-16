import { Container, Graphics } from 'pixi.js';
import type { EnemyTypeId } from '../sim/data/enemies';
import { getTileType } from '../sim/data/maps';
import type {
  BoardState,
  EnemyEntity,
  MapDefinition,
  TileType,
} from '../sim/state/types';
import {
  IDENTITY_CAMERA,
  PATH_RECESS,
  PILLAR_HEIGHT,
  TILE_DEPTH,
  TILE_H,
  TILE_W,
  computeIsoCamera,
  gridToIso,
  isoToTile,
  type IsoCamera,
  type IsoPoint,
} from './iso/projection';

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

export class BoardRenderer {
  private readonly map: MapDefinition;
  private readonly boardContainer = new Container();
  private readonly underShadowLayer = new Graphics();
  private readonly terrainLayer = new Graphics();
  private readonly conduitPulseLayer = new Graphics();
  private readonly portalLayer = new Graphics();
  private readonly hoverTerrainLayer = new Graphics();
  private readonly entityLayer = new Container();
  private readonly hoverElevatedLayer = new Graphics();

  private readonly enemyVisuals = new Map<string, EnemyVisual>();

  private camera: IsoCamera = IDENTITY_CAMERA;
  private hovered: HoveredTile | null = null;
  private viewportWidth = 1280;
  private viewportHeight = 720;

  constructor(stage: Container, map: MapDefinition) {
    this.map = map;

    this.entityLayer.sortableChildren = true;

    this.boardContainer.addChild(
      this.underShadowLayer,
      this.terrainLayer,
      this.conduitPulseLayer,
      this.portalLayer,
      this.hoverTerrainLayer,
      this.entityLayer,
      this.hoverElevatedLayer,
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

  resize(width: number, height: number): void {
    this.viewportWidth = Math.max(1, width);
    this.viewportHeight = Math.max(1, height);
    this.camera = computeIsoCamera(
      this.viewportWidth,
      this.viewportHeight,
      this.map.cols,
      this.map.rows,
      { top: 116, right: 32, bottom: 44, left: 32 },
    );

    this.boardContainer.position.set(this.camera.originX, this.camera.originY);
    this.boardContainer.scale.set(this.camera.scale);
  }

  handlePointerMove(screenX: number, screenY: number): HoveredTile | null {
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
    if (!this.hovered) return;
    this.hovered = null;
    this.hoverTerrainLayer.clear();
    this.hoverElevatedLayer.clear();
  }

  /**
   * Returns the frontmost enemy ID under screen coordinates (screenX, screenY), or null.
   */
  pickEnemyAt(
    screenX: number,
    screenY: number,
    board: BoardState,
    alpha: number,
  ): string | null {
    if (board.enemies.length === 0) return null;

    const localX = (screenX - this.camera.originX) / this.camera.scale;
    const localY = (screenY - this.camera.originY) / this.camera.scale;

    const sorted = [...board.enemies].sort(
      (a, b) => b.x + b.y - (a.x + a.y),
    );

    for (const enemy of sorted) {
      const interpX = enemy.prevX + (enemy.x - enemy.prevX) * alpha;
      const interpY = enemy.prevY + (enemy.y - enemy.prevY) * alpha;
      const iso = gridToIso(interpX, interpY, IDENTITY_CAMERA);

      const cx = iso.x;
      const cy = iso.y + PATH_RECESS + getBodyCenterYOffset(enemy.type);
      const hitRadius = enemy.isBoss ? 34 : 22;

      if (Math.hypot(localX - cx, localY - cy) <= hitRadius) {
        return enemy.id;
      }
    }

    return null;
  }

  render(
    board: BoardState,
    alpha: number,
    elapsedVisualSec: number,
    currentTick = 0,
  ): void {
    this.drawDynamicConduits(elapsedVisualSec);
    this.drawDynamicPortals(elapsedVisualSec);
    this.syncEnemies(board, alpha, elapsedVisualSec, currentTick);
  }

  destroy(): void {
    this.enemyVisuals.clear();
    this.boardContainer.destroy({ children: true });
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

    const visual: EnemyVisual = {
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

    return visual;
  }

  private drawEnemySilhouette(g: Graphics, type: EnemyTypeId): void {
    g.clear();

    switch (type) {
      case 'ASH_SKITTER': {
        // Compact sharp spiked orange dart/triangle (#FF9500)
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
        // Heavy wide square steel shield-block prism (#8D99AE)
        g.poly([-12, -22, 0, -27, 12, -22, 0, -17])
          .fill({ color: PALETTE.huskHighlight })
          .stroke({ width: 1.3, color: PALETTE.huskTrim });
        g.poly([-12, -22, 0, -17, 0, -2, -12, -7])
          .fill({ color: PALETTE.huskTrim })
          .stroke({ width: 1.1, color: 0x2a3140 });
        g.poly([0, -17, 12, -22, 12, -7, 0, -2])
          .fill({ color: PALETTE.huskSteel })
          .stroke({ width: 1.1, color: 0x2a3140 });
        // Vertical armor plate rib
        g.poly([-4, -15, 4, -15, 4, -6, -4, -6]).stroke({
          width: 1.4,
          color: PALETTE.huskHighlight,
          alpha: 0.75,
        });
        break;
      }

      case 'AEGIS_WRAITH': {
        // Hovering cyan crystal diamond (#00F5D4)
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
        // Sleek twin-bladed violet phantom (#9D4EDD)
        g.poly([0, -27, 8, -15, 11, -3, 3, -8, 0, -2, -3, -8, -11, -3, -8, -15])
          .fill({ color: PALETTE.stalkerViolet })
          .stroke({ width: 1.4, color: PALETTE.stalkerEyes });
        g.poly([0, -27, 0, -2, -3, -8, -11, -3, -8, -15]).fill({ color: 0x6a25a8 });
        break;
      }

      case 'CINDER_BRUTE': {
        // Broad horned crimson monolith (#FF3B30)
        // Left & right horns
        g.poly([-11, -24, -17, -34, -6, -27]).fill({ color: 0xff9500 });
        g.poly([11, -24, 17, -34, 6, -27]).fill({ color: 0xff9500 });
        // Hex torso
        g.poly([0, -31, 14, -22, 13, -6, 0, -1, -13, -6, -14, -22])
          .fill({ color: PALETTE.bruteCrimson })
          .stroke({ width: 1.6, color: 0xff8a80 });
        g.poly([0, -31, 0, -1, -13, -6, -14, -22]).fill({ color: 0xb81d17 });
        // Obsidian chest plate
        g.poly([0, -22, 7, -16, 0, -8, -7, -16]).fill({ color: PALETTE.brutePlate });
        break;
      }

      case 'TITHE_WISP': {
        // Small rapid gold-violet spark diamond (#E0A96D + #9D4EDD)
        g.poly([0, -21, 7, -13, 0, -5, -7, -13])
          .fill({ color: PALETTE.titheGold })
          .stroke({ width: 1.3, color: PALETTE.conduitViolet });
        g.circle(0, -13, 2.5).fill({ color: 0xfff3d6 });
        break;
      }

      case 'GILDED_HUSK': {
        // ~1.65x massive gilded obsidian juggernaut (#E0A96D & #1A1E29)
        g.poly([-20, -36, 0, -45, 20, -36, 0, -27])
          .fill({ color: PALETTE.titheGold })
          .stroke({ width: 1.8, color: 0xffe4b5 });
        g.poly([-20, -36, 0, -27, 0, -3, -20, -12])
          .fill({ color: 0x1a1e29 })
          .stroke({ width: 1.5, color: PALETTE.titheGold });
        g.poly([0, -27, 20, -36, 20, -12, 0, -3])
          .fill({ color: 0x2b2319 })
          .stroke({ width: 1.5, color: PALETTE.titheGold });
        // Gilded core crest
        g.poly([0, -25, 7, -17, 0, -9, -7, -17]).fill({ color: PALETTE.titheGold });
        break;
      }

      case 'VEXED_WARDEN': {
        // ~1.9x imposing crimson/violet cursed sovereign (#FF3B30, #9D4EDD)
        // Crown spires
        g.poly([-16, -40, -22, -56, -8, -44]).fill({ color: PALETTE.conduitViolet });
        g.poly([16, -40, 22, -56, 8, -44]).fill({ color: PALETTE.conduitViolet });
        g.poly([0, -46, 5, -60, -5, -60]).fill({ color: PALETTE.bruteCrimson });
        // Sovereign monolith body
        g.poly([0, -52, 22, -34, 18, -8, 0, -2, -18, -8, -22, -34])
          .fill({ color: PALETTE.bruteCrimson })
          .stroke({ width: 2, color: PALETTE.conduitViolet });
        g.poly([0, -52, 0, -2, -18, -8, -22, -34]).fill({ color: 0x6b1116 });
        // Inner cursed violet core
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

    // Cloaked visibility: body fades to 0.32 while eyes remain bright on overlay
    visual.body.alpha = enemy.cloaked ? 0.32 : 1.0;

    const isFlashing =
      enemy.lastDamagedTick >= 0 && currentTick - enemy.lastDamagedTick <= 4;

    // Redraw dynamic overlay (shield rings, eyes, enrage aura, boss rotating runes, hit flash)
    this.drawDynamicOverlay(visual.overlay, enemy, elapsedSec, isFlashing);

    // Redraw HP / Shield bars only when changed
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

    // VEIL_STALKER glowing violet eyes (always full brightness even when cloaked)
    if (enemy.type === 'VEIL_STALKER') {
      g.circle(-3, -18, 1.7).fill({ color: PALETTE.stalkerEyes });
      g.circle(3, -18, 1.7).fill({ color: PALETTE.stalkerEyes });
    }

    // AEGIS_WRAITH cyan shield aura while shield > 0
    if (enemy.type === 'AEGIS_WRAITH' && enemy.shield > 0) {
      const pulse = 0.55 + 0.35 * Math.sin(elapsedSec * 5.0);
      g.ellipse(0, -16, 15, 19).stroke({
        width: 1.8,
        color: PALETTE.wraithCyan,
        alpha: pulse,
      });
    }

    // CINDER_BRUTE crimson enrage pulse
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

    // GILDED_HUSK rotating golden rune ring
    if (enemy.type === 'GILDED_HUSK') {
      const angle = elapsedSec * 1.6;
      const pts: number[] = [];
      for (let i = 0; i < 6; i += 1) {
        const a = angle + (i * Math.PI) / 3;
        pts.push(Math.cos(a) * 24, -4 + Math.sin(a) * 11);
      }
      g.poly(pts).stroke({ width: 1.5, color: PALETTE.titheGold, alpha: 0.75 });
    }

    // VEXED_WARDEN counter-rotating outer rune rings & shield halo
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

    // HP bar
    g.rect(x0 - 1, baseY - 1, width + 2, height + 2)
      .fill({ color: PALETTE.barBg, alpha: 0.9 })
      .stroke({ width: 1, color: PALETTE.barBorder });

    if (hpRatio > 0) {
      g.rect(x0, baseY, width * hpRatio, height).fill({ color: PALETTE.hpBarFill });
    }

    // Optional Shield bar stacked 3px above HP bar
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
