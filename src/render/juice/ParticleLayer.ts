import { Graphics } from 'pixi.js';

export interface ParticleBurstOptions {
  x: number;
  y: number;
  count: number;
  colors: number[];
  speedMin?: number;
  speedMax?: number;
  lifeMin?: number;
  lifeMax?: number;
  sizeMin?: number;
  sizeMax?: number;
  ring?: boolean;
}

interface GeoParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  angle: number;
  spin: number;
  color: number;
  shape: 'TRIANGLE' | 'DIAMOND';
}

export const MAX_PARTICLES = 160;

export class ParticleLayer extends Graphics {
  private readonly particles: GeoParticle[] = [];
  private rngState = 0x51a7f319;

  private nextRand(): number {
    this.rngState = (this.rngState * 1664525 + 1013904223) >>> 0;
    return this.rngState / 0x100000000;
  }

  spawnBurst(opts: ParticleBurstOptions): void {
    const count = Math.max(0, Math.floor(opts.count));
    if (count === 0 || opts.colors.length === 0) return;

    const speedMin = opts.speedMin ?? 45;
    const speedMax = opts.speedMax ?? 125;
    const lifeMin = opts.lifeMin ?? 0.25;
    const lifeMax = opts.lifeMax ?? 0.52;
    const sizeMin = opts.sizeMin ?? 2.8;
    const sizeMax = opts.sizeMax ?? 5.5;

    for (let i = 0; i < count; i += 1) {
      if (this.particles.length >= MAX_PARTICLES) {
        this.particles.shift();
      }

      const baseAngle = opts.ring
        ? (i / count) * Math.PI * 2 + (this.nextRand() - 0.5) * 0.25
        : this.nextRand() * Math.PI * 2;
      const speed = speedMin + this.nextRand() * (speedMax - speedMin);
      const life = lifeMin + this.nextRand() * (lifeMax - lifeMin);
      const size = sizeMin + this.nextRand() * (sizeMax - sizeMin);
      const color = opts.colors[i % opts.colors.length] ?? 0xffffff;

      this.particles.push({
        x: opts.x,
        y: opts.y,
        vx: Math.cos(baseAngle) * speed,
        vy: Math.sin(baseAngle) * speed * 0.65 - (opts.ring ? 10 : 28),
        age: 0,
        life,
        size,
        angle: baseAngle,
        spin: (this.nextRand() - 0.5) * 14,
        color,
        shape: i % 2 === 0 ? 'TRIANGLE' : 'DIAMOND',
      });
    }
  }

  update(dtSec: number): void {
    this.clear();
    if (this.particles.length === 0) return;

    const drag = Math.exp(-4.5 * Math.max(0, dtSec));
    const gravity = 80;

    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i]!;
      p.age += dtSec;
      if (p.age >= p.life) {
        this.particles.splice(i, 1);
        continue;
      }

      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.vx *= drag;
      p.vy = p.vy * drag + gravity * dtSec;
      p.angle += p.spin * dtSec;

      const t = p.age / p.life;
      const alpha = 1 - t * t;
      const s = p.size * (1 - 0.55 * t);
      const cos = Math.cos(p.angle);
      const sin = Math.sin(p.angle);

      if (p.shape === 'TRIANGLE') {
        const x1 = p.x + cos * s * 1.4;
        const y1 = p.y + sin * s * 1.4;
        const x2 = p.x + Math.cos(p.angle + 2.2) * s;
        const y2 = p.y + Math.sin(p.angle + 2.2) * s;
        const x3 = p.x + Math.cos(p.angle - 2.2) * s;
        const y3 = p.y + Math.sin(p.angle - 2.2) * s;
        this.poly([x1, y1, x2, y2, x3, y3]).fill({ color: p.color, alpha });
      } else {
        const w = s * 1.3;
        const h = s * 0.7;
        const x1 = p.x + cos * w;
        const y1 = p.y + sin * w;
        const x2 = p.x - sin * h;
        const y2 = p.y + cos * h;
        const x3 = p.x - cos * w;
        const y3 = p.y - sin * w;
        const x4 = p.x + sin * h;
        const y4 = p.y - cos * h;
        this.poly([x1, y1, x2, y2, x3, y3, x4, y4]).fill({
          color: p.color,
          alpha,
        });
      }
    }
  }

  clearAll(): void {
    this.particles.length = 0;
    this.clear();
  }
}
