import { Container, Graphics } from 'pixi.js';
import type { BoardState, MapDefinition, TestWalkerEntity, TileType } from '../sim/state/types';
import { getTileType } from '../sim/data/maps';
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

  walkerOuter: 0xff9500,
  walkerCore: 0xffd180,
  walkerEdge: 0xff5e00,
} as const;

export interface HoveredTile {
  x: number;
  y: number;
  tileType: TileType;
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

  // Left (SW) extruded wall
  g.poly([topW.x, topW.y, topS.x, topS.y, botS.x, botS.y, botW.x, botW.y]).fill({
    color: colors.left,
  });

  // Right (SE) extruded wall
  g.poly([topS.x, topS.y, topE.x, topE.y, botE.x, botE.y, botS.x, botS.y]).fill({
    color: colors.right,
  });

  // Top isometric diamond face
  g.poly([topN.x, topN.y, topE.x, topE.y, topS.x, topS.y, topW.x, topW.y])
    .fill({ color: colors.top })
    .stroke({
      width: 1.25,
      color: colors.border,
      alpha: colors.borderAlpha ?? 1,
    });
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

  private readonly walkerGraphics = new Map<string, Graphics>();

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
      { top: 76, right: 32, bottom: 44, left: 32 },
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

  render(board: BoardState, alpha: number, elapsedVisualSec: number): void {
    this.drawDynamicConduits(elapsedVisualSec);
    this.drawDynamicPortals(elapsedVisualSec);
    this.syncEntities(board, alpha, elapsedVisualSec);
  }

  destroy(): void {
    this.walkerGraphics.clear();
    this.boardContainer.destroy({ children: true });
  }

  private buildStaticArena(): void {
    this.underShadowLayer.clear();
    this.terrainLayer.clear();

    // Subtle ground drop-shadow under the entire 12x8 arena slab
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

    // Pre-index path tiles to draw directional chevrons
    const pathDirectionMap = new Map<string, { dx: number; dy: number }>();
    for (let i = 0; i < this.map.pathTiles.length - 1; i += 1) {
      const curr = this.map.pathTiles[i]!;
      const next = this.map.pathTiles[i + 1]!;
      pathDirectionMap.set(`${curr.x},${curr.y}`, {
        dx: next.x - curr.x,
        dy: next.y - curr.y,
      });
    }

    // Painter's order back-to-front: sum = x + y ascending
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
          // Inner recessed dark socket on conduit tile
          this.terrainLayer
            .poly(tileDiamondPoints(center.x, center.y, 0.68))
            .fill({ color: 0x121521 })
            .stroke({ width: 1.2, color: PALETTE.conduitCyan, alpha: 0.45 });
        } else {
          // BUILD & BLOCKED base plinth
          drawIsoPrism(this.terrainLayer, center.x, center.y, 0, TILE_DEPTH, {
            top: PALETTE.buildTop,
            left: PALETTE.buildLeft,
            right: PALETTE.buildRight,
            border: PALETTE.buildBorder,
          });

          if (type === 'BUILD') {
            // Subtle inner geometric bevel line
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
    // Perpendicular vector in grid space (-dy, dx)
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

    // Tiny trailing tick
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

    // Subtle carved geometric crest on top of corner pillar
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

      // Outer violet aura
      this.conduitPulseLayer
        .poly(tileDiamondPoints(center.x, center.y, 0.68))
        .stroke({
          width: 2,
          color: PALETTE.conduitViolet,
          alpha: 0.45 + 0.4 * phase,
        });

      // Inner pulsing cyan rune diamond
      this.conduitPulseLayer
        .poly(tileDiamondPoints(center.x, center.y, 0.36 + 0.05 * pulse))
        .fill({ color: PALETTE.conduitCyan, alpha: 0.14 + 0.18 * phase })
        .stroke({
          width: 1.8,
          color: PALETTE.conduitCyan,
          alpha: 0.65 + 0.35 * phase,
        });

      // Core sigil node
      this.conduitPulseLayer
        .circle(center.x, center.y, 3.2 + phase * 1.1)
        .fill({ color: PALETTE.conduitCyan, alpha: 0.9 });
    }
  }

  private drawDynamicPortals(elapsedSec: number): void {
    this.portalLayer.clear();
    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 4.0);

    // Spawn Rift (#FF3B30)
    const spawn = gridToIso(this.map.spawn.x, this.map.spawn.y, IDENTITY_CAMERA);
    const spawnY = spawn.y + PATH_RECESS;
    this.portalLayer
      .poly(tileDiamondPoints(spawn.x, spawnY, 0.72))
      .fill({ color: PALETTE.spawn, alpha: 0.14 + 0.12 * pulse })
      .stroke({ width: 2.2, color: PALETTE.spawn, alpha: 0.75 + 0.25 * pulse });
    this.portalLayer
      .poly(tileDiamondPoints(spawn.x, spawnY, 0.34))
      .fill({ color: PALETTE.spawn, alpha: 0.45 + 0.3 * pulse });

    // Sanctum Exit (#00F5D4)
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

    // Crisp corner brackets on buildable tiles
    if (isBuildable) {
      this.hoverTerrainLayer
        .poly(tileDiamondPoints(center.x, center.y + yOffset, 0.56))
        .stroke({ width: 1.2, color, alpha: 0.55 });
    }
  }

  private syncEntities(board: BoardState, alpha: number, elapsedSec: number): void {
    const activeIds = new Set<string>();

    for (const entity of board.entities) {
      if (entity.kind !== 'TEST_WALKER') continue;
      activeIds.add(entity.id);

      let g = this.walkerGraphics.get(entity.id);
      if (!g) {
        g = this.createWalkerGraphic();
        this.walkerGraphics.set(entity.id, g);
        this.entityLayer.addChild(g);
      }

      this.updateWalkerTransform(g, entity, alpha, elapsedSec);
    }

    for (const [id, g] of this.walkerGraphics.entries()) {
      if (!activeIds.has(id)) {
        this.entityLayer.removeChild(g);
        g.destroy();
        this.walkerGraphics.delete(id);
      }
    }
  }

  private createWalkerGraphic(): Graphics {
    const g = new Graphics();

    // Ground contact shadow
    g.ellipse(0, 2, 13, 6.5).fill({ color: 0x050609, alpha: 0.7 });

    // Outer ember glow halo
    g.poly([0, -28, 12, -13, 0, -2, -12, -13]).fill({
      color: PALETTE.walkerOuter,
      alpha: 0.25,
    });

    // Faceted 2.5D diamond sentinel silhouette (left dark facet, right bright facet)
    g.poly([0, -26, 0, -4, -9.5, -13]).fill({ color: PALETTE.walkerEdge });
    g.poly([0, -26, 9.5, -13, 0, -4]).fill({ color: PALETTE.walkerOuter });
    g.poly([0, -26, 9.5, -13, 0, -4, -9.5, -13]).stroke({
      width: 1.5,
      color: PALETTE.walkerCore,
      alpha: 0.9,
    });

    // Inner bright core diamond
    g.poly([0, -19, 4, -13, 0, -8, -4, -13]).fill({
      color: PALETTE.walkerCore,
      alpha: 0.95,
    });

    return g;
  }

  private updateWalkerTransform(
    g: Graphics,
    entity: TestWalkerEntity,
    alpha: number,
    elapsedSec: number,
  ): void {
    const t = entity.wrappedThisTick ? 1 : alpha;
    const interpX = entity.prevX + (entity.x - entity.prevX) * t;
    const interpY = entity.prevY + (entity.y - entity.prevY) * t;

    const iso = gridToIso(interpX, interpY, IDENTITY_CAMERA);
    const hoverBob = Math.sin(elapsedSec * 7.5) * 1.8;

    g.position.set(iso.x, iso.y + PATH_RECESS + hoverBob);
    g.zIndex = Math.round((interpX + interpY) * 1000) + 10;
  }
}
