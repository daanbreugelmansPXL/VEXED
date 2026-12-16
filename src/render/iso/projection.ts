export const TILE_W = 96;
export const TILE_H = 48;
export const TILE_DEPTH = 14;
export const PILLAR_HEIGHT = 28;
export const PATH_RECESS = 3;

export interface IsoPoint {
  x: number;
  y: number;
}

export interface GridCoords {
  gx: number;
  gy: number;
}

export interface TileCoords {
  x: number;
  y: number;
}

export interface IsoCamera {
  originX: number;
  originY: number;
  scale: number;
}

export interface ViewportPadding {
  top?: number;
  right?: number;
  bottom?: number;
  left?: number;
}

export const IDENTITY_CAMERA: IsoCamera = {
  originX: 0,
  originY: 0,
  scale: 1,
};

/**
 * Projects continuous grid coordinates (gx, gy) to 2:1 isometric screen coordinates.
 * Tile (x, y) center is at gridToIso(x, y, camera).
 */
export function gridToIso(
  gx: number,
  gy: number,
  camera: IsoCamera = IDENTITY_CAMERA,
): IsoPoint {
  const halfW = TILE_W * 0.5;
  const halfH = TILE_H * 0.5;
  return {
    x: camera.originX + (gx - gy) * halfW * camera.scale,
    y: camera.originY + (gx + gy) * halfH * camera.scale,
  };
}

/**
 * Inverse-projects screen coordinates (sx, sy) back to continuous grid coordinates (gx, gy).
 */
export function isoToGrid(
  sx: number,
  sy: number,
  camera: IsoCamera = IDENTITY_CAMERA,
): GridCoords {
  const halfW = TILE_W * 0.5;
  const halfH = TILE_H * 0.5;
  const dx = (sx - camera.originX) / camera.scale;
  const dy = (sy - camera.originY) / camera.scale;

  const u = dx / halfW;
  const v = dy / halfH;

  return {
    gx: (u + v) * 0.5,
    gy: (v - u) * 0.5,
  };
}

/**
 * Maps screen coordinates to the hovered discrete tile (x, y) or null if outside the board.
 */
export function isoToTile(
  sx: number,
  sy: number,
  camera: IsoCamera,
  cols: number,
  rows: number,
): TileCoords | null {
  const { gx, gy } = isoToGrid(sx, sy, camera);
  const rawX = Math.round(gx);
  const rawY = Math.round(gy);
  const x = rawX === 0 ? 0 : rawX;
  const y = rawY === 0 ? 0 : rawY;

  if (x < 0 || x >= cols || y < 0 || y >= rows) {
    return null;
  }

  return { x, y };
}

/**
 * Computes a responsive camera transform that centers and fits the full isometric board
 * (including corner pillar height and tile extrusion depth) inside the viewport.
 */
export function computeIsoCamera(
  viewportWidth: number,
  viewportHeight: number,
  cols: number,
  rows: number,
  padding: ViewportPadding = {},
): IsoCamera {
  const padTop = padding.top ?? 24;
  const padRight = padding.right ?? 24;
  const padBottom = padding.bottom ?? 24;
  const padLeft = padding.left ?? 24;

  const halfW = TILE_W * 0.5;
  const halfH = TILE_H * 0.5;

  const minX = -rows * halfW;
  const maxX = cols * halfW;
  const minY = -halfH - PILLAR_HEIGHT;
  const maxY = (cols + rows - 1) * halfH + TILE_DEPTH;

  const boardW = maxX - minX;
  const boardH = maxY - minY;

  const availW = Math.max(1, viewportWidth - padLeft - padRight);
  const availH = Math.max(1, viewportHeight - padTop - padBottom);

  const scale = Math.max(0.1, Math.min(availW / boardW, availH / boardH, 1.35));

  const originX = padLeft + (availW - boardW * scale) * 0.5 - minX * scale;
  const originY = padTop + (availH - boardH * scale) * 0.5 - minY * scale;

  return { originX, originY, scale };
}
