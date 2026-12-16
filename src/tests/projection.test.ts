import { describe, expect, it } from 'vitest';
import {
  IDENTITY_CAMERA,
  PILLAR_HEIGHT,
  TILE_DEPTH,
  TILE_H,
  TILE_W,
  computeIsoCamera,
  gridToIso,
  isoToGrid,
  isoToTile,
} from '../render/iso/projection';

describe('Isometric projection (2:1)', () => {
  it('exposes exact tile geometry constants', () => {
    expect(TILE_W).toBe(96);
    expect(TILE_H).toBe(48);
    expect(TILE_DEPTH).toBe(14);
  });

  it('roundtrips gridToIso <-> isoToGrid accurately on all 12x8 tile centers', () => {
    const cameras = [
      IDENTITY_CAMERA,
      computeIsoCamera(1280, 720, 12, 8),
      computeIsoCamera(1920, 1080, 12, 8),
      computeIsoCamera(800, 600, 12, 8),
    ];

    for (const camera of cameras) {
      for (let y = 0; y < 8; y += 1) {
        for (let x = 0; x < 12; x += 1) {
          const iso = gridToIso(x, y, camera);
          const back = isoToGrid(iso.x, iso.y, camera);
          expect(back.gx).toBeCloseTo(x, 6);
          expect(back.gy).toBeCloseTo(y, 6);
        }
      }
    }
  });

  it('resolves tile centers and slight interior diamond offsets via isoToTile', () => {
    const camera = computeIsoCamera(1280, 720, 12, 8);

    for (let y = 0; y < 8; y += 1) {
      for (let x = 0; x < 12; x += 1) {
        const center = gridToIso(x, y, camera);
        expect(isoToTile(center.x, center.y, camera, 12, 8)).toEqual({ x, y });

        const slightOffset = gridToIso(x + 0.25, y - 0.25, camera);
        expect(isoToTile(slightOffset.x, slightOffset.y, camera, 12, 8)).toEqual({ x, y });
      }
    }

    const outsideTop = gridToIso(-1, 0, camera);
    const outsideRight = gridToIso(12, 4, camera);
    expect(isoToTile(outsideTop.x, outsideTop.y, camera, 12, 8)).toBeNull();
    expect(isoToTile(outsideRight.x, outsideRight.y, camera, 12, 8)).toBeNull();
  });

  it('centers and fits the full 12x8 board within viewport bounds across aspect ratios', () => {
    const viewports = [
      { w: 1280, h: 720 },
      { w: 1920, h: 1080 },
      { w: 960, h: 540 },
      { w: 640, h: 720 },
    ];

    for (const vp of viewports) {
      const camera = computeIsoCamera(vp.w, vp.h, 12, 8);
      const topPeak = gridToIso(-0.5, -0.5, camera);
      const bottomPeak = gridToIso(11.5, 7.5, camera);
      const leftPeak = gridToIso(-0.5, 7.5, camera);
      const rightPeak = gridToIso(11.5, -0.5, camera);

      expect(camera.scale).toBeGreaterThan(0);
      expect(leftPeak.x).toBeGreaterThanOrEqual(0);
      expect(rightPeak.x).toBeLessThanOrEqual(vp.w);
      expect(topPeak.y - PILLAR_HEIGHT * camera.scale).toBeGreaterThanOrEqual(0);
      expect(bottomPeak.y + TILE_DEPTH * camera.scale).toBeLessThanOrEqual(vp.h);
    }
  });
});
