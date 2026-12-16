import { Application } from 'pixi.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import styles from './App.module.css';
import { BoardRenderer, PALETTE, type HoveredTile } from './render/BoardRenderer';
import { SimulationLoop } from './sim/core/loop';
import { getMapById } from './sim/data/maps';
import type { SimSpeed } from './sim/state/types';
import { Hud } from './ui/Hud';

interface HudSnapshot {
  tick: number;
  cash: number;
  eco: number;
  vex: number;
  hp: number;
  paused: boolean;
  speed: SimSpeed;
}

function readSnapshot(sim: SimulationLoop): HudSnapshot {
  const state = sim.getState();
  const board = state.boards[0]!;
  return {
    tick: state.tick,
    cash: board.cash,
    eco: board.eco,
    vex: board.vex,
    hp: board.hp,
    paused: state.paused,
    speed: state.speed,
  };
}

export function App() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const simRef = useRef<SimulationLoop | null>(null);
  if (!simRef.current) {
    simRef.current = new SimulationLoop(1337, 1);
  }

  const [hud, setHud] = useState<HudSnapshot>(() => readSnapshot(simRef.current!));
  const [hoveredTile, setHoveredTile] = useState<HoveredTile | null>(null);

  const syncHudFromSim = useCallback(() => {
    if (!simRef.current) return;
    const next = readSnapshot(simRef.current);
    setHud((prev) => {
      if (
        prev.tick === next.tick &&
        prev.cash === next.cash &&
        prev.eco === next.eco &&
        prev.vex === next.vex &&
        prev.hp === next.hp &&
        prev.paused === next.paused &&
        prev.speed === next.speed
      ) {
        return prev;
      }
      return next;
    });
  }, []);

  const handleTogglePause = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;
    sim.enqueueCommand({ type: 'TOGGLE_PAUSE' });
    sim.flushCommands();
    syncHudFromSim();
  }, [syncHudFromSim]);

  const handleToggleSpeed = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;
    sim.enqueueCommand({ type: 'TOGGLE_SPEED' });
    sim.flushCommands();
    syncHudFromSim();
  }, [syncHudFromSim]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Space' && !event.repeat) {
        event.preventDefault();
        handleTogglePause();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [handleTogglePause]);

  useEffect(() => {
    const host = hostRef.current;
    const sim = simRef.current;
    if (!host || !sim) return;

    let destroyed = false;
    let initialized = false;
    let boardRenderer: BoardRenderer | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let visualTimeSec = 0;

    const app = new Application();

    const cleanupCanvasListeners: Array<() => void> = [];

    const setup = async () => {
      const initialWidth = Math.max(1, host.clientWidth || window.innerWidth);
      const initialHeight = Math.max(1, host.clientHeight || window.innerHeight);

      await app.init({
        width: initialWidth,
        height: initialHeight,
        backgroundColor: PALETTE.bg,
        antialias: true,
        resolution: Math.min(window.devicePixelRatio || 1, 2),
        autoDensity: true,
      });

      initialized = true;
      if (destroyed) {
        app.destroy(true, { children: true });
        return;
      }

      host.replaceChildren(app.canvas);

      const initialBoard = sim.getState().boards[0]!;
      const map = getMapById(initialBoard.mapId);
      boardRenderer = new BoardRenderer(app.stage, map);
      boardRenderer.resize(initialWidth, initialHeight);

      const updateSize = (width: number, height: number) => {
        const w = Math.max(1, Math.floor(width));
        const h = Math.max(1, Math.floor(height));
        app.renderer.resize(w, h);
        boardRenderer?.resize(w, h);
      };

      resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          updateSize(entry.contentRect.width, entry.contentRect.height);
        }
      });
      resizeObserver.observe(host);

      const onWindowResize = () => {
        updateSize(host.clientWidth || window.innerWidth, host.clientHeight || window.innerHeight);
      };
      window.addEventListener('resize', onWindowResize);
      cleanupCanvasListeners.push(() =>
        window.removeEventListener('resize', onWindowResize),
      );

      const onPointerMove = (event: PointerEvent) => {
        if (!boardRenderer) return;
        const rect = app.canvas.getBoundingClientRect();
        const sx = event.clientX - rect.left;
        const sy = event.clientY - rect.top;
        const tile = boardRenderer.handlePointerMove(sx, sy);
        setHoveredTile((prev) => {
          if (
            prev?.x === tile?.x &&
            prev?.y === tile?.y &&
            prev?.tileType === tile?.tileType
          ) {
            return prev;
          }
          return tile ? { ...tile } : null;
        });
      };

      const onPointerLeave = () => {
        boardRenderer?.clearHover();
        setHoveredTile((prev) => (prev === null ? prev : null));
      };

      app.canvas.addEventListener('pointermove', onPointerMove);
      app.canvas.addEventListener('pointerleave', onPointerLeave);
      cleanupCanvasListeners.push(() => {
        app.canvas.removeEventListener('pointermove', onPointerMove);
        app.canvas.removeEventListener('pointerleave', onPointerLeave);
      });

      app.ticker.add((ticker) => {
        const dtSec = ticker.deltaMS / 1000;
        visualTimeSec += dtSec;

        sim.advance(dtSec);
        const board = sim.getState().boards[0]!;
        boardRenderer?.render(board, sim.getInterpolationAlpha(), visualTimeSec);
        syncHudFromSim();
      });
    };

    void setup();

    return () => {
      destroyed = true;
      resizeObserver?.disconnect();
      for (const off of cleanupCanvasListeners) {
        off();
      }
      if (initialized) {
        boardRenderer?.destroy();
        app.destroy(true, { children: true });
      }
    };
  }, [syncHudFromSim]);

  return (
    <main className={styles.viewport}>
      <div ref={hostRef} className={styles.stageHost} />
      <Hud
        tick={hud.tick}
        cash={hud.cash}
        eco={hud.eco}
        vex={hud.vex}
        hp={hud.hp}
        paused={hud.paused}
        speed={hud.speed}
        hoveredTile={hoveredTile}
        onTogglePause={handleTogglePause}
        onToggleSpeed={handleToggleSpeed}
      />
    </main>
  );
}
