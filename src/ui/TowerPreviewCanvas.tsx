import { useEffect, useRef } from 'react';
import { TOWER_DEFINITIONS, type TowerTypeId } from '../sim/data/towers';

export interface TowerPreviewCanvasProps {
  towerType: TowerTypeId;
}

/**
 * Non-playable live attack showcase canvas (~240x116) for Armory inspection.
 * Automatically fires the selected tower's signature attack every 1.2s.
 */
export function TowerPreviewCanvas({ towerType }: TowerPreviewCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = 240;
    const height = 116;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let rafId = 0;
    const startMs = performance.now();
    const cycleSec = 1.2;
    const def = TOWER_DEFINITIONS[towerType];

    const towerX = 48;
    const towerY = 66;
    const targets = [
      { x: 150, y: 66 },
      { x: 184, y: 50 },
      { x: 204, y: 80 },
    ] as const;

    const drawDiamond = (
      cx: number,
      cy: number,
      rx: number,
      ry: number,
      fill: string,
      stroke: string,
    ) => {
      ctx.beginPath();
      ctx.moveTo(cx, cy - ry);
      ctx.lineTo(cx + rx, cy);
      ctx.lineTo(cx, cy + ry);
      ctx.lineTo(cx - rx, cy);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    };

    const frame = (nowMs: number) => {
      const elapsed = (nowMs - startMs) / 1000;
      const t = (elapsed % cycleSec) / cycleSec; // 0..1 every 1.2s

      // Background matte obsidian + scan grid
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = '#08090E';
      ctx.fillRect(0, 0, width, height);

      ctx.strokeStyle = 'rgba(200, 208, 224, 0.06)';
      ctx.lineWidth = 1;
      for (let gx = -height; gx < width + height; gx += 26) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx + 60, height);
        ctx.stroke();
      }
      for (let gy = 20; gy < height; gy += 22) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(width, gy);
        ctx.stroke();
      }

      // Tower plinth & turret
      drawDiamond(towerX, towerY + 12, 22, 11, '#151822', '#2E354A');
      const recoil = t < 0.14 ? Math.sin((t / 0.14) * Math.PI) * 3 : 0;
      ctx.fillStyle = '#1E2332';
      ctx.strokeStyle = def.accentHex;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(towerX, towerY - 22 + recoil);
      ctx.lineTo(towerX + 11, towerY + 4);
      ctx.lineTo(towerX, towerY + 10);
      ctx.lineTo(towerX - 11, towerY + 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Dummy enemy silhouettes
      const dummyCount =
        towerType === 'HEX_CONDUIT' || towerType === 'BONE_REAPER'
          ? 3
          : towerType === 'SHARD_RAIL'
            ? 2
            : 1;

      for (let i = 0; i < dummyCount; i += 1) {
        const tg = targets[i]!;
        const isCloakedPreview = towerType === 'LANTERN_WARD' && t < 0.35;
        ctx.save();
        ctx.globalAlpha = isCloakedPreview ? 0.35 : 0.95;
        drawDiamond(
          tg.x,
          tg.y + 8,
          12,
          6,
          'rgba(0,0,0,0.55)',
          'rgba(255,255,255,0.08)',
        );
        ctx.fillStyle =
          towerType === 'LANTERN_WARD' ? '#9D4EDD' : '#8D99AE';
        ctx.strokeStyle =
          towerType === 'LANTERN_WARD' && t >= 0.35 ? '#72EFDD' : '#2A3042';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(tg.x, tg.y - 14);
        ctx.lineTo(tg.x + 8, tg.y + 2);
        ctx.lineTo(tg.x, tg.y + 8);
        ctx.lineTo(tg.x - 8, tg.y + 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Signature Attack VFX
      const t0 = targets[0]!;
      const t1 = targets[1]!;
      const t2 = targets[2]!;

      if (towerType === 'CINDER_SPIRE') {
        if (t < 0.45) {
          const p = t / 0.45;
          const px = towerX + (t0.x - towerX) * p;
          const py = towerY - 14 + (t0.y - (towerY - 14)) * p - Math.sin(p * Math.PI) * 26;
          ctx.fillStyle = '#FF9500';
          ctx.beginPath();
          ctx.arc(px, py, 4.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const p = (t - 0.45) / 0.55;
          ctx.strokeStyle = `rgba(255, 107, 26, ${1 - p})`;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.ellipse(t0.x, t0.y + 4, 8 + p * 32, 4 + p * 16, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (towerType === 'TAR_CENSER') {
        if (t < 0.45) {
          const p = t / 0.45;
          const px = towerX + (t0.x - towerX) * p;
          const py = towerY - 12 + (t0.y - (towerY - 12)) * p - Math.sin(p * Math.PI) * 24;
          ctx.fillStyle = '#00D4B4';
          ctx.beginPath();
          ctx.arc(px, py, 5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const p = (t - 0.45) / 0.55;
          ctx.fillStyle = `rgba(0, 212, 180, ${0.35 * (1 - p * 0.6)})`;
          ctx.strokeStyle = `rgba(0, 212, 180, ${0.9 * (1 - p)})`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.ellipse(t0.x, t0.y + 6, 14 + p * 24, 7 + p * 12, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      } else if (towerType === 'SHARD_RAIL') {
        if (t < 0.32) {
          const p = t / 0.32;
          ctx.strokeStyle = '#00F5D4';
          ctx.lineWidth = 3 * (1 - p * 0.5);
          ctx.beginPath();
          ctx.moveTo(towerX + 6, towerY - 12);
          ctx.lineTo(t1.x + 28, t1.y - 6);
          ctx.stroke();
          ctx.strokeStyle = '#E61938';
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
      } else if (towerType === 'LANTERN_WARD') {
        const pulse = (elapsed * 1.4) % 1;
        ctx.strokeStyle = `rgba(114, 239, 221, ${0.55 * (1 - pulse)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(towerX, towerY + 4, 22 + pulse * 130, 12 + pulse * 62, 0, 0, Math.PI * 2);
        ctx.stroke();
        if (t >= 0.2 && t <= 0.75) {
          ctx.strokeStyle = 'rgba(114, 239, 221, 0.85)';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(towerX, towerY - 15);
          ctx.lineTo(t0.x, t0.y - 6);
          ctx.stroke();
        }
      } else if (towerType === 'BONE_REAPER') {
        if (t < 0.4) {
          const p = t / 0.4;
          ctx.strokeStyle = `rgba(230, 25, 56, ${1 - p})`;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.ellipse(towerX + 36, towerY + 2, 18 + p * 82, 10 + p * 40, 0, -0.9, 1.3);
          ctx.stroke();
        }
      } else if (towerType === 'HEX_CONDUIT') {
        if (t < 0.36) {
          const alpha = 1 - t / 0.36;
          ctx.strokeStyle = `rgba(168, 85, 247, ${alpha})`;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(towerX, towerY - 16);
          ctx.lineTo((towerX + t0.x) * 0.5, towerY - 22);
          ctx.lineTo(t0.x, t0.y - 6);
          ctx.lineTo((t0.x + t1.x) * 0.5, t0.y - 16);
          ctx.lineTo(t1.x, t1.y - 4);
          ctx.lineTo((t1.x + t2.x) * 0.5, t1.y + 8);
          ctx.lineTo(t2.x, t2.y - 4);
          ctx.stroke();
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [towerType]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        width: '240px',
        height: '116px',
        display: 'block',
        border: '1px solid rgba(200, 208, 224, 0.22)',
        background: '#08090E',
      }}
    />
  );
}
