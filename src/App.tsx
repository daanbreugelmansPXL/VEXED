import { Application } from 'pixi.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import styles from './App.module.css';
import { BoardRenderer, PALETTE, type HoveredTile } from './render/BoardRenderer';
import { SimulationLoop } from './sim/core/loop';
import { getMapById } from './sim/data/maps';
import { TOWER_ORDER, type TowerTypeId } from './sim/data/towers';
import type { BoardStatus, SimSpeed, TargetingMode, TowerEntity } from './sim/state/types';
import {
  canCallWaveEarly,
  canTriggerTithe,
  computeEarlyCallBonusCash,
} from './sim/systems/economy';
import { Hud } from './ui/Hud';
import { TowerDock } from './ui/TowerDock';
import { TowerInspector } from './ui/TowerInspector';

interface HudSnapshot {
  tick: number;
  status: BoardStatus;
  currentWave: number;
  maxWaves: number;
  waveTimerTicks: number;
  ecoTimerTicks: number;
  titheCooldownTicks: number;
  cash: number;
  eco: number;
  vex: number;
  maxVex: number;
  hp: number;
  maxHp: number;
  canTithe: boolean;
  canEarlyCall: boolean;
  earlyCallBonusCash: number;
  paused: boolean;
  speed: SimSpeed;
}

function readSnapshot(sim: SimulationLoop): HudSnapshot {
  const state = sim.getState();
  const board = state.boards[0]!;
  return {
    tick: state.tick,
    status: board.status,
    currentWave: board.currentWave,
    maxWaves: board.maxWaves,
    waveTimerTicks: board.waveTimerTicks,
    ecoTimerTicks: board.ecoTimerTicks,
    titheCooldownTicks: board.titheCooldownTicks,
    cash: board.cash,
    eco: board.eco,
    vex: board.vex,
    maxVex: board.maxVex,
    hp: board.hp,
    maxHp: board.maxHp,
    canTithe: canTriggerTithe(board),
    canEarlyCall: canCallWaveEarly(board),
    earlyCallBonusCash: computeEarlyCallBonusCash(board),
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
  const rendererRef = useRef<BoardRenderer | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(() => readSnapshot(simRef.current!));
  const [hoveredTile, setHoveredTile] = useState<HoveredTile | null>(null);
  const [selectedBuildType, setSelectedBuildType] = useState<TowerTypeId | null>(null);
  const [selectedTowerId, setSelectedTowerId] = useState<string | null>(null);
  const [selectedTower, setSelectedTower] = useState<TowerEntity | null>(null);

  const selectedBuildRef = useRef<TowerTypeId | null>(selectedBuildType);
  selectedBuildRef.current = selectedBuildType;
  const selectedTowerIdRef = useRef<string | null>(selectedTowerId);
  selectedTowerIdRef.current = selectedTowerId;

  const syncHudFromSim = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;
    const next = readSnapshot(sim);
    setHud((prev) => {
      if (
        prev.tick === next.tick &&
        prev.status === next.status &&
        prev.currentWave === next.currentWave &&
        prev.waveTimerTicks === next.waveTimerTicks &&
        prev.ecoTimerTicks === next.ecoTimerTicks &&
        prev.titheCooldownTicks === next.titheCooldownTicks &&
        prev.cash === next.cash &&
        prev.eco === next.eco &&
        prev.vex === next.vex &&
        prev.hp === next.hp &&
        prev.canTithe === next.canTithe &&
        prev.canEarlyCall === next.canEarlyCall &&
        prev.earlyCallBonusCash === next.earlyCallBonusCash &&
        prev.paused === next.paused &&
        prev.speed === next.speed
      ) {
        return prev;
      }
      return next;
    });

    const activeId = selectedTowerIdRef.current;
    if (activeId) {
      const found = sim.getState().boards[0]!.towers.find((t) => t.id === activeId);
      setSelectedTower(found ? { ...found } : null);
      if (!found) {
        setSelectedTowerId(null);
      }
    } else {
      setSelectedTower((prev) => (prev === null ? prev : null));
    }
  }, []);

  useEffect(() => {
    rendererRef.current?.setBuildPreview(selectedBuildType);
  }, [selectedBuildType]);

  useEffect(() => {
    rendererRef.current?.setSelectedTower(selectedTowerId);
  }, [selectedTowerId]);

  const handleSelectBuildType = useCallback((type: TowerTypeId | null) => {
    setSelectedBuildType(type);
    if (type !== null) {
      setSelectedTowerId(null);
      setSelectedTower(null);
    }
  }, []);

  const handleTogglePause = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;
    sim.enqueueCommand({ type: 'TOGGLE_PAUSE' });
    const events = sim.flushCommands();
    rendererRef.current?.ingestEvents(events);
    syncHudFromSim();
  }, [syncHudFromSim]);

  const handleToggleSpeed = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;
    sim.enqueueCommand({ type: 'TOGGLE_SPEED' });
    const events = sim.flushCommands();
    rendererRef.current?.ingestEvents(events);
    syncHudFromSim();
  }, [syncHudFromSim]);

  const handleTriggerTithe = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;
    sim.enqueueCommand({ type: 'TRIGGER_TITHE' });
    const events = sim.flushCommands();
    rendererRef.current?.ingestEvents(events);
    syncHudFromSim();
  }, [syncHudFromSim]);

  const handleCallWaveEarly = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;
    sim.enqueueCommand({ type: 'CALL_WAVE_EARLY' });
    const events = sim.flushCommands();
    rendererRef.current?.ingestEvents(events);
    syncHudFromSim();
  }, [syncHudFromSim]);

  const handleSetTargeting = useCallback(
    (towerId: string, targeting: TargetingMode) => {
      const sim = simRef.current;
      if (!sim) return;
      sim.enqueueCommand({ type: 'SET_TARGETING', towerId, targeting });
      sim.flushCommands();
      syncHudFromSim();
    },
    [syncHudFromSim],
  );

  const handleSellTower = useCallback(
    (towerId: string) => {
      const sim = simRef.current;
      if (!sim) return;
      sim.enqueueCommand({ type: 'SELL_TOWER', towerId });
      sim.flushCommands();
      setSelectedTowerId(null);
      setSelectedTower(null);
      syncHudFromSim();
    },
    [syncHudFromSim],
  );

  const handleRestart = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;
    sim.enqueueCommand({ type: 'RESTART_MATCH' });
    sim.flushCommands();
    setSelectedBuildType(null);
    setSelectedTowerId(null);
    setSelectedTower(null);
    syncHudFromSim();
  }, [syncHudFromSim]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;

      if (event.code === 'Space') {
        event.preventDefault();
        handleTogglePause();
      } else if (event.code === 'KeyT') {
        event.preventDefault();
        handleTriggerTithe();
      } else if (event.code === 'KeyN') {
        event.preventDefault();
        handleCallWaveEarly();
      } else if (event.code === 'Escape') {
        setSelectedBuildType(null);
        setSelectedTowerId(null);
        setSelectedTower(null);
      } else if (event.code === 'Delete' || event.code === 'Backspace') {
        if (selectedTowerIdRef.current) {
          event.preventDefault();
          handleSellTower(selectedTowerIdRef.current);
        }
      } else if (event.code >= 'Digit1' && event.code <= 'Digit6') {
        const idx = Number(event.code.slice(5)) - 1;
        const type = TOWER_ORDER[idx];
        if (type) {
          event.preventDefault();
          handleSelectBuildType(selectedBuildRef.current === type ? null : type);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [
    handleTogglePause,
    handleTriggerTithe,
    handleCallWaveEarly,
    handleSellTower,
    handleSelectBuildType,
  ]);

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
      rendererRef.current = boardRenderer;
      boardRenderer.resize(initialWidth, initialHeight);
      boardRenderer.setBuildPreview(selectedBuildRef.current);
      boardRenderer.setSelectedTower(selectedTowerIdRef.current);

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
        updateSize(
          host.clientWidth || window.innerWidth,
          host.clientHeight || window.innerHeight,
        );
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

        if (selectedBuildRef.current) {
          app.canvas.style.cursor = 'crosshair';
        } else if (tile) {
          const hasTower = sim
            .getState()
            .boards[0]!.towers.some((t) => t.gx === tile.x && t.gy === tile.y);
          app.canvas.style.cursor = hasTower ? 'pointer' : 'default';
        } else {
          app.canvas.style.cursor = 'default';
        }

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

      const onPointerDown = (event: PointerEvent) => {
        if (!boardRenderer) return;

        if (event.button === 2) {
          setSelectedBuildType(null);
          setSelectedTowerId(null);
          setSelectedTower(null);
          return;
        }

        if (event.button !== 0) return;

        const rect = app.canvas.getBoundingClientRect();
        const sx = event.clientX - rect.left;
        const sy = event.clientY - rect.top;
        const tile = boardRenderer.handlePointerMove(sx, sy);

        const buildType = selectedBuildRef.current;
        if (buildType) {
          if (!tile) return;
          sim.enqueueCommand({
            type: 'PLACE_TOWER',
            towerType: buildType,
            gx: tile.x,
            gy: tile.y,
          });
          const events = sim.flushCommands();
          boardRenderer.ingestEvents(events);
          const placed = events.find((e) => e.type === 'TOWER_PLACED');
          if (placed && placed.type === 'TOWER_PLACED') {
            if (!event.shiftKey) {
              setSelectedBuildType(null);
              setSelectedTowerId(placed.towerId);
            }
          }
          syncHudFromSim();
          return;
        }

        if (tile) {
          const board = sim.getState().boards[0]!;
          const tower = board.towers.find(
            (t) => t.gx === tile.x && t.gy === tile.y,
          );
          if (tower) {
            setSelectedTowerId(tower.id);
            setSelectedTower({ ...tower });
            return;
          }
        }

        setSelectedTowerId(null);
        setSelectedTower(null);
      };

      const onContextMenu = (event: MouseEvent) => {
        event.preventDefault();
        setSelectedBuildType(null);
        setSelectedTowerId(null);
        setSelectedTower(null);
      };

      const onPointerLeave = () => {
        boardRenderer?.clearHover();
        app.canvas.style.cursor = 'default';
        setHoveredTile((prev) => (prev === null ? prev : null));
      };

      app.canvas.addEventListener('pointermove', onPointerMove);
      app.canvas.addEventListener('pointerdown', onPointerDown);
      app.canvas.addEventListener('contextmenu', onContextMenu);
      app.canvas.addEventListener('pointerleave', onPointerLeave);
      cleanupCanvasListeners.push(() => {
        app.canvas.removeEventListener('pointermove', onPointerMove);
        app.canvas.removeEventListener('pointerdown', onPointerDown);
        app.canvas.removeEventListener('contextmenu', onContextMenu);
        app.canvas.removeEventListener('pointerleave', onPointerLeave);
      });

      app.ticker.add((ticker) => {
        const dtSec = ticker.deltaMS / 1000;
        visualTimeSec += dtSec;

        const events = sim.advance(dtSec);
        boardRenderer?.ingestEvents(events);
        const state = sim.getState();
        const board = state.boards[0]!;
        boardRenderer?.render(
          board,
          sim.getInterpolationAlpha(),
          visualTimeSec,
          state.tick,
          dtSec,
        );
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
        rendererRef.current = null;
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
        status={hud.status}
        currentWave={hud.currentWave}
        maxWaves={hud.maxWaves}
        waveTimerTicks={hud.waveTimerTicks}
        ecoTimerTicks={hud.ecoTimerTicks}
        titheCooldownTicks={hud.titheCooldownTicks}
        cash={hud.cash}
        eco={hud.eco}
        vex={hud.vex}
        maxVex={hud.maxVex}
        hp={hud.hp}
        maxHp={hud.maxHp}
        canTithe={hud.canTithe}
        canEarlyCall={hud.canEarlyCall}
        earlyCallBonusCash={hud.earlyCallBonusCash}
        paused={hud.paused}
        speed={hud.speed}
        hoveredTile={hoveredTile}
        onTriggerTithe={handleTriggerTithe}
        onCallWaveEarly={handleCallWaveEarly}
        onTogglePause={handleTogglePause}
        onToggleSpeed={handleToggleSpeed}
        onRestart={handleRestart}
      />
      <TowerDock
        cash={hud.cash}
        selectedBuildType={selectedBuildType}
        onSelectBuildType={handleSelectBuildType}
      />
      {selectedTower ? (
        <TowerInspector
          tower={selectedTower}
          onSetTargeting={handleSetTargeting}
          onSell={handleSellTower}
          onClose={() => {
            setSelectedTowerId(null);
            setSelectedTower(null);
          }}
        />
      ) : null}
    </main>
  );
}
