import { Container, Text } from 'pixi.js';

export interface FloatingTextSpawnOptions {
  text: string;
  x: number;
  y: number;
  color: number;
  strokeColor?: number;
  fontSize?: number;
  duration?: number;
  popScale?: number;
  vy?: number;
}

interface FloatingTextItem {
  label: Text;
  active: boolean;
  age: number;
  duration: number;
  popScale: number;
  vy: number;
}

export const MAX_FLOATING_TEXTS = 48;

export class FloatingTextLayer extends Container {
  private readonly items: FloatingTextItem[] = [];

  spawn(opts: FloatingTextSpawnOptions): void {
    let slot = this.items.find((item) => !item.active);

    if (!slot) {
      if (this.items.length < MAX_FLOATING_TEXTS) {
        const label = new Text({
          text: '',
          style: {
            fontFamily: 'Consolas, JetBrains Mono, monospace',
            fontSize: 13,
            fontWeight: 'bold',
            fill: 0xffffff,
            stroke: { color: 0x0d0f14, width: 3 },
          },
        });
        label.anchor.set(0.5, 0.5);
        this.addChild(label);
        slot = {
          label,
          active: false,
          age: 0,
          duration: 0.7,
          popScale: 1.2,
          vy: -28,
        };
        this.items.push(slot);
      } else {
        // Recycle oldest active item
        slot = this.items.reduce((oldest, curr) =>
          curr.age / curr.duration > oldest.age / oldest.duration ? curr : oldest,
        );
      }
    }

    slot.active = true;
    slot.age = 0;
    slot.duration = opts.duration ?? 0.72;
    slot.popScale = opts.popScale ?? 1.25;
    slot.vy = opts.vy ?? -28;

    slot.label.text = opts.text;
    slot.label.style.fill = opts.color;
    slot.label.style.stroke = {
      color: opts.strokeColor ?? 0x0d0f14,
      width: 3,
    };
    slot.label.style.fontSize = opts.fontSize ?? 13;
    slot.label.position.set(opts.x, opts.y);
    slot.label.scale.set(slot.popScale);
    slot.label.alpha = 1;
    slot.label.visible = true;
  }

  update(dtSec: number): void {
    if (dtSec <= 0) return;

    for (const item of this.items) {
      if (!item.active) continue;
      item.age += dtSec;

      if (item.age >= item.duration) {
        item.active = false;
        item.label.visible = false;
        continue;
      }

      const t = item.age / item.duration;
      item.label.y += item.vy * dtSec;

      // Pop settle during first 0.16s
      const settle = Math.min(1, item.age / 0.16);
      const scale = item.popScale + (1 - item.popScale) * settle;
      item.label.scale.set(scale);

      // Fade out in last 35% of duration
      if (t > 0.65) {
        item.label.alpha = Math.max(0, 1 - (t - 0.65) / 0.35);
      } else {
        item.label.alpha = 1;
      }
    }
  }

  clear(): void {
    for (const item of this.items) {
      item.active = false;
      item.label.visible = false;
    }
  }
}
