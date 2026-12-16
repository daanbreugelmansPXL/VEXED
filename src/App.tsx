import { Application } from 'pixi.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import styles from './App.module.css';
import {
  BoardRenderer,
  PALETTE,
  type HoveredTile,
  type PowerTargetMode,
} from './render/BoardRenderer';
import { isoToGrid } from './render/iso/projection';
import { ComboAudio } from './render/juice/ComboAudio';
import type { SimEvent } from './sim/core/events';
import { SimulationLoop } from './sim/core/loop';
import type { HexContractId } from './sim/data/contracts';
import { getMapById } from './sim/data/maps';
import type { VexPowerId } from './sim/data/powers';
import { TOWER_ORDER, type TowerTypeId } from './sim/data/towers';
import type { UpgradePath } from './sim/data/upgrades';
import type {
  ActiveHexContract,
  BoardStatus,
  RunStats,
  SimSpeed,
  TargetingMode,
  TowerEntity,
} from './sim/state/types';
import { getTowerInspectorLinks } from './sim/systems/chemistry';
import {
  canCallWaveEarly,
  canTriggerTithe,
  computeEarlyCallBonusCash,
} from './sim/systems/economy';
import {
  canActivatePower,
  isTowerEligibleForOverVex,
} from './sim/systems/powers';
import {
  getEffectiveFireRate,
  getEffectiveTowerRange,
} from './sim/systems/upgrades';
import { HexContractBar } from './ui/HexContractBar';
import { Hud } from './ui/Hud';
import { RunEndModal } from './ui/RunEndModal';
import { StartOverlay } from './ui/StartOverlay';
import {
  generateRandomSeed,
  getDailySeed,
  loadBestRun,
  saveBestRunAfterMatch,
  type BestRunRecord,
} from './ui/storage';
import { TowerDock } from './ui/TowerDock';
import {
  TowerInspector,
  type InspectorChemistryLink,
} from './ui/TowerInspector';
import { VexPowerBar } from './ui/VexPowerBar';

interface HudSnapshot {
  seed: number;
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
  vexedCount: number;
  hasEligibleOverVexTower: boolean;
  powerCooldowns: Record<VexPowerId, number>;
  offeredContracts: HexContractId[];
  activeContract: ActiveHexContract | null;
  stats: RunStats;
  paused: boolean;
  speed: SimSpeed;
}

function readSnapshot(sim: SimulationLoop): HudSnapshot {
  const state = sim.getState();
  const board = state.boards[0]!;
  return {
    seed: state.seed,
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
    vexedCount: board.enemies.filter((e) => e.hp > 0 && e.vexedRemainingSec > 0)
      .length,
    hasEligibleOverVexTower: board.towers.some((t) =>
      isTowerEligibleForOverVex(t),
    ),
    powerCooldowns: { ...board.powerCooldowns },
    offeredContracts: [...board.offeredContracts],
    activeContract: board.activeContract ? { ...board.activeContract } : null,
    stats: { ...board.stats },
    paused: state.paused,
    speed: state.speed,
  };
}

export function App() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const simRef = useRef<SimulationLoop | null>(null);
  if (!simRef.current) {
    const initial = new SimulationLoop(getDailySeed(), 1);
    initial.setPaused(true);
    simRef.current = initial;
  }
  const rendererRef = useRef<BoardRenderer | null>(null);
  const audioRef = useRef<ComboAudio | null>(null);
  if (!audioRef.current) {
    audioRef.current = new ComboAudio();
  }

  const [hud, setHud] = useState<HudSnapshot>(() => readSnapshot(simRef.current!));
  const [showStartOverlay, setShowStartOverlay] = useState(true);
  const [bestRun, setBestRun] = useState<BestRunRecord>(() => loadBestRun());
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [muted, setMuted] = useState(() => audioRef.current!.isMuted());
  const [leakFlashActive, setLeakFlashActive] = useState(false);

  const [hoveredTile, setHoveredTile] = useState<HoveredTile | null>(null);
  const [selectedBuildType, setSelectedBuildType] = useState<TowerTypeId | null>(null);
  const [selectedTowerId, setSelectedTowerId] = useState<string | null>(null);
  const [selectedTower, setSelectedTower] = useState<TowerEntity | null>(null);
  const [selectedTowerLinks, setSelectedTowerLinks] = useState<
    InspectorChemistryLink[]
  >([]);
  const [selectedTowerRate, setSelectedTowerRate] = useState(1);
  const [selectedTowerRange, setSelectedTowerRange] = useState(2);
  const [activePowerMode, setActivePowerMode] = useState<PowerTargetMode>(null);

  const selectedBuildRef = useRef<TowerTypeId | null>(selectedBuildType);
  selectedBuildRef.current = selectedBuildType;
  const selectedTowerIdRef = useRef<string | null>(selectedTowerId);
  selectedTowerIdRef.current = selectedTowerId;
  const activePowerModeRef = useRef<PowerTargetMode>(activePowerMode);
  activePowerModeRef.current = activePowerMode;
  const showStartOverlayRef = useRef<boolean>(showStartOverlay);
  showStartOverlayRef.current = showStartOverlay;

  const hitStopRef = useRef(0);
  const leakTimerRef = useRef<number | null>(null);
  const runRecordedRef = useRef(false);

  const processSimEvents = useCallback((events: readonly SimEvent[]) => {
    if (events.length === 0) return;

    rendererRef.current?.ingestEvents(events);
    audioRef.current?.handleEvents(events);

    for (const ev of events) {
      if (
        (ev.type === 'POWER_ACTIVATED' && ev.power === 'CATACLYSM') ||
        ev.type === 'BOSS_THRESHOLD_TRIGGERED' ||
        ev.type === 'TOWER_EVOLVED' ||
        (ev.type === 'ENEMY_KILLED' &&
          (ev.enemyType === 'GILDED_HUSK' || ev.enemyType === 'VEXED_WARDEN'))
      ) {
        hitStopRef.current = Math.min(0.07, Math.max(hitStopRef.current, 0.055));
      } else if (ev.type === 'ENEMY_LEAKED') {
        setLeakFlashActive(true);
        if (leakTimerRef.current !== null) {
          window.clearTimeout(leakTimerRef.current);
        }
        leakTimerRef.current = window.setTimeout(() => {
          setLeakFlashActive(false);
          leakTimerRef.current = null;
        }, 320);
      } else if (ev.type === 'MATCH_ENDED' && !runRecordedRef.current) {
        runRecordedRef.current = true;
        const board = simRef.current?.getState().boards[0];
        if (board) {
          const result = saveBestRunAfterMatch(
            ev.status,
            board.currentWave,
            board.stats,
          );
          setBestRun(result.record);
          setIsNewRecord(result.isNewRecord);
        }
      }
    }
  }, []);

  const syncHudFromSim = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;
    const next = readSnapshot(sim);
    setHud((prev) => {
      if (
        prev.seed === next.seed &&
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
        prev.vexedCount === next.vexedCount &&
        prev.hasEligibleOverVexTower === next.hasEligibleOverVexTower &&
        prev.powerCooldowns.OVER_VEX === next.powerCooldowns.OVER_VEX &&
        prev.powerCooldowns.RIFT_SHACKLE === next.powerCooldowns.RIFT_SHACKLE &&
        prev.powerCooldowns.CATACLYSM === next.powerCooldowns.CATACLYSM &&
        prev.offeredContracts.join(',') === next.offeredContracts.join(',') &&
        prev.activeContract?.id === next.activeContract?.id &&
        prev.activeContract?.remainingTicks === next.activeContract?.remainingTicks &&
        prev.activeContract?.leaksTaken === next.activeContract?.leaksTaken &&
        prev.stats.totalKills === next.stats.totalKills &&
        prev.stats.totalDamageDealt === next.stats.totalDamageDealt &&
        prev.paused === next.paused &&
        prev.speed === next.speed
      ) {
        return prev;
      }
      return next;
    });

    const board = sim.getState().boards[0]!;
    const activeId = selectedTowerIdRef.current;
    if (activeId) {
      const found = board.towers.find((t) => t.id === activeId);
      setSelectedTower(found ? { ...found } : null);
      setSelectedTowerLinks(found ? getTowerInspectorLinks(board, found.id) : []);
      if (found) {
        setSelectedTowerRate(getEffectiveFireRate(board, found));
        setSelectedTowerRange(getEffectiveTowerRange(found));
      } else {
        setSelectedTowerId(null);
      }
    } else {
      setSelectedTower((prev) => (prev === null ? prev : null));
      setSelectedTowerLinks((prev) => (prev.length === 0 ? prev : []));
    }
  }, []);

  useEffect(() => {
    rendererRef.current?.setBuildPreview(selectedBuildType);
  }, [selectedBuildType]);

  useEffect(() => {
    rendererRef.current?.setSelectedTower(selectedTowerId);
  }, [selectedTowerId]);

  useEffect(() => {
    rendererRef.current?.setPowerTargetMode(activePowerMode);
  }, [activePowerMode]);

  useEffect(() => {
    const unlockOnce = () => {
      audioRef.current?.unlock();
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
      if (leakTimerRef.current !== null) {
        window.clearTimeout(leakTimerRef.current);
      }
      audioRef.current?.destroy();
    };
  }, []);

  const handleToggleMute = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.unlock();
    const nextMuted = audio.toggleMuted();
    setMuted(nextMuted);
  }, []);

  const handleStartRun = useCallback(
    (seed: number) => {
      const sim = simRef.current;
      if (!sim) return;
      audioRef.current?.unlock();
      hitStopRef.current = 0;
      runRecordedRef.current = false;
      setIsNewRecord(false);
      setLeakFlashActive(false);

      sim.enqueueCommand({ type: 'RESTART_MATCH', seed });
      const restartEvents = sim.flushCommands();
      const unpauseEvents = sim.setPaused(false);
      processSimEvents([...restartEvents, ...unpauseEvents]);

      setSelectedBuildType(null);
      setSelectedTowerId(null);
      setSelectedTower(null);
      setSelectedTowerLinks([]);
      setActivePowerMode(null);
      setShowStartOverlay(false);
      syncHudFromSim();
    },
    [processSimEvents, syncHudFromSim],
  );

  const handleRetrySameSeed = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;
    handleStartRun(sim.getState().seed);
  }, [handleStartRun]);

  const handleNewRandomSeed = useCallback(() => {
    handleStartRun(generateRandomSeed());
  }, [handleStartRun]);

  const handleMainMenu = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;
    hitStopRef.current = 0;
    runRecordedRef.current = false;
    setIsNewRecord(false);
    setLeakFlashActive(false);

    sim.enqueueCommand({ type: 'RESTART_MATCH', seed: sim.getState().seed });
    const restartEvents = sim.flushCommands();
    const pauseEvents = sim.setPaused(true);
    processSimEvents([...restartEvents, ...pauseEvents]);

    setSelectedBuildType(null);
    setSelectedTowerId(null);
    setSelectedTower(null);
    setSelectedTowerLinks([]);
    setActivePowerMode(null);
    setShowStartOverlay(true);
    syncHudFromSim();
  }, [processSimEvents, syncHudFromSim]);

  const handleSelectBuildType = useCallback((type: TowerTypeId | null) => {
    setSelectedBuildType(type);
    if (type !== null) {
      setActivePowerMode(null);
      setSelectedTowerId(null);
      setSelectedTower(null);
      setSelectedTowerLinks([]);
    }
  }, []);

  const handleTriggerPower = useCallback(
    (power: VexPowerId) => {
      const sim = simRef.current;
      if (!sim) return;
      const board = sim.getState().boards[0]!;

      if (power === 'CATACLYSM') {
        if (!canActivatePower(board, 'CATACLYSM')) return;
        sim.enqueueCommand({ type: 'ACTIVATE_POWER', power: 'CATACLYSM' });
        processSimEvents(sim.flushCommands());
        setActivePowerMode(null);
        syncHudFromSim();
        return;
      }

      if (power === 'OVER_VEX') {
        if (activePowerModeRef.current === 'OVER_VEX') {
          setActivePowerMode(null);
          return;
        }
        const selId = selectedTowerIdRef.current;
        if (selId && canActivatePower(board, 'OVER_VEX', selId)) {
          sim.enqueueCommand({
            type: 'ACTIVATE_POWER',
            power: 'OVER_VEX',
            towerId: selId,
          });
          processSimEvents(sim.flushCommands());
          setActivePowerMode(null);
          syncHudFromSim();
          return;
        }
        if (canActivatePower(board, 'OVER_VEX')) {
          setSelectedBuildType(null);
          setActivePowerMode('OVER_VEX');
        }
        return;
      }

      if (power === 'RIFT_SHACKLE') {
        if (activePowerModeRef.current === 'RIFT_SHACKLE') {
          setActivePowerMode(null);
          return;
        }
        if (canActivatePower(board, 'RIFT_SHACKLE')) {
          setSelectedBuildType(null);
          setActivePowerMode('RIFT_SHACKLE');
        }
      }
    },
    [processSimEvents, syncHudFromSim],
  );

  const handleTogglePause = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;
    sim.enqueueCommand({ type: 'TOGGLE_PAUSE' });
    processSimEvents(sim.flushCommands());
    syncHudFromSim();
  }, [processSimEvents, syncHudFromSim]);

  const handleToggleSpeed = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;
    sim.enqueueCommand({ type: 'TOGGLE_SPEED' });
    processSimEvents(sim.flushCommands());
    syncHudFromSim();
  }, [processSimEvents, syncHudFromSim]);

  const handleTriggerTithe = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;
    sim.enqueueCommand({ type: 'TRIGGER_TITHE' });
    processSimEvents(sim.flushCommands());
    syncHudFromSim();
  }, [processSimEvents, syncHudFromSim]);

  const handleCallWaveEarly = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;
    sim.enqueueCommand({ type: 'CALL_WAVE_EARLY' });
    processSimEvents(sim.flushCommands());
    syncHudFromSim();
  }, [processSimEvents, syncHudFromSim]);

  const handleUpgradeTower = useCallback(
    (towerId: string, path: UpgradePath) => {
      const sim = simRef.current;
      if (!sim) return;
      sim.enqueueCommand({ type: 'UPGRADE_TOWER', towerId, path });
      processSimEvents(sim.flushCommands());
      syncHudFromSim();
    },
    [processSimEvents, syncHudFromSim],
  );

  const handleEvolveTower = useCallback(
    (towerId: string) => {
      const sim = simRef.current;
      if (!sim) return;
      sim.enqueueCommand({ type: 'EVOLVE_TOWER', towerId });
      processSimEvents(sim.flushCommands());
      syncHudFromSim();
    },
    [processSimEvents, syncHudFromSim],
  );

  const handleAcceptContract = useCallback(
    (contractId: HexContractId) => {
      const sim = simRef.current;
      if (!sim) return;
      sim.enqueueCommand({ type: 'ACCEPT_CONTRACT', contractId });
      processSimEvents(sim.flushCommands());
      syncHudFromSim();
    },
    [processSimEvents, syncHudFromSim],
  );

  const handleDismissContracts = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;
    sim.enqueueCommand({ type: 'DISMISS_CONTRACTS' });
    processSimEvents(sim.flushCommands());
    syncHudFromSim();
  }, [processSimEvents, syncHudFromSim]);

  const handleSetTargeting = useCallback(
    (towerId: string, targeting: TargetingMode) => {
      const sim = simRef.current;
      if (!sim) return;
      sim.enqueueCommand({ type: 'SET_TARGETING', towerId, targeting });
      processSimEvents(sim.flushCommands());
      syncHudFromSim();
    },
    [processSimEvents, syncHudFromSim],
  );

  const handleSellTower = useCallback(
    (towerId: string) => {
      const sim = simRef.current;
      if (!sim) return;
      sim.enqueueCommand({ type: 'SELL_TOWER', towerId });
      processSimEvents(sim.flushCommands());
      setSelectedTowerId(null);
      setSelectedTower(null);
      setSelectedTowerLinks([]);
      syncHudFromSim();
    },
    [processSimEvents, syncHudFromSim],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;

      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.code === 'KeyM') {
        event.preventDefault();
        handleToggleMute();
        return;
      }

      if (showStartOverlayRef.current) {
        return;
      }

      if (event.code === 'Space') {
        event.preventDefault();
        handleTogglePause();
      } else if (event.code === 'KeyT') {
        event.preventDefault();
        handleTriggerTithe();
      } else if (event.code === 'KeyN') {
        event.preventDefault();
        handleCallWaveEarly();
      } else if (event.code === 'KeyQ') {
        event.preventDefault();
        handleTriggerPower('OVER_VEX');
      } else if (event.code === 'KeyW') {
        event.preventDefault();
        handleTriggerPower('RIFT_SHACKLE');
      } else if (event.code === 'KeyE') {
        event.preventDefault();
        handleTriggerPower('CATACLYSM');
      } else if (event.code === 'Escape') {
        setActivePowerMode(null);
        setSelectedBuildType(null);
        setSelectedTowerId(null);
        setSelectedTower(null);
        setSelectedTowerLinks([]);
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
    handleToggleMute,
    handleTogglePause,
    handleTriggerTithe,
    handleCallWaveEarly,
    handleTriggerPower,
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
      boardRenderer.setPowerTargetMode(activePowerModeRef.current);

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

        if (selectedBuildRef.current || activePowerModeRef.current) {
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
        if (!boardRenderer || showStartOverlayRef.current) return;

        if (event.button === 2) {
          setActivePowerMode(null);
          setSelectedBuildType(null);
          setSelectedTowerId(null);
          setSelectedTower(null);
          setSelectedTowerLinks([]);
          return;
        }

        if (event.button !== 0) return;

        const rect = app.canvas.getBoundingClientRect();
        const sx = event.clientX - rect.left;
        const sy = event.clientY - rect.top;
        const tile = boardRenderer.handlePointerMove(sx, sy);

        const powerMode = activePowerModeRef.current;
        if (powerMode === 'RIFT_SHACKLE') {
          const gridPt = isoToGrid(sx, sy, boardRenderer.getCamera());
          sim.enqueueCommand({
            type: 'ACTIVATE_POWER',
            power: 'RIFT_SHACKLE',
            x: gridPt.gx,
            y: gridPt.gy,
          });
          processSimEvents(sim.flushCommands());
          setActivePowerMode(null);
          syncHudFromSim();
          return;
        }

        if (powerMode === 'OVER_VEX') {
          if (!tile) return;
          const board = sim.getState().boards[0]!;
          const targetTower = board.towers.find(
            (t) => t.gx === tile.x && t.gy === tile.y,
          );
          if (targetTower && isTowerEligibleForOverVex(targetTower)) {
            sim.enqueueCommand({
              type: 'ACTIVATE_POWER',
              power: 'OVER_VEX',
              towerId: targetTower.id,
            });
            processSimEvents(sim.flushCommands());
            setActivePowerMode(null);
            setSelectedTowerId(targetTower.id);
            syncHudFromSim();
          }
          return;
        }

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
          processSimEvents(events);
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
            setSelectedTowerLinks(getTowerInspectorLinks(board, tower.id));
            setSelectedTowerRate(getEffectiveFireRate(board, tower));
            setSelectedTowerRange(getEffectiveTowerRange(tower));
            return;
          }
        }

        setSelectedTowerId(null);
        setSelectedTower(null);
        setSelectedTowerLinks([]);
      };

      const onContextMenu = (event: MouseEvent) => {
        event.preventDefault();
        setActivePowerMode(null);
        setSelectedBuildType(null);
        setSelectedTowerId(null);
        setSelectedTower(null);
        setSelectedTowerLinks([]);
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

        if (hitStopRef.current > 0) {
          hitStopRef.current = Math.max(0, hitStopRef.current - dtSec);
        } else {
          const events = sim.advance(dtSec);
          processSimEvents(events);
        }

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
  }, [processSimEvents, syncHudFromSim]);

  const showRunControls = !showStartOverlay;

  return (
    <main className={styles.viewport}>
      <div ref={hostRef} className={styles.stageHost} />
      <div
        className={`${styles.leakVignette} ${
          leakFlashActive ? styles.leakVignetteActive : ''
        }`}
        aria-hidden="true"
      />
      <Hud
        seed={hud.seed}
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
        muted={muted}
        hoveredTile={hoveredTile}
        onTriggerTithe={handleTriggerTithe}
        onCallWaveEarly={handleCallWaveEarly}
        onTogglePause={handleTogglePause}
        onToggleSpeed={handleToggleSpeed}
        onToggleMute={handleToggleMute}
      />
      {showRunControls ? (
        <>
          <HexContractBar
            offeredContracts={hud.offeredContracts}
            activeContract={hud.activeContract}
            onAccept={handleAcceptContract}
            onDismiss={handleDismissContracts}
          />
          <div className={styles.bottomDockGroup}>
            <TowerDock
              cash={hud.cash}
              selectedBuildType={selectedBuildType}
              onSelectBuildType={handleSelectBuildType}
            />
            <VexPowerBar
              status={hud.status}
              vex={hud.vex}
              vexedCount={hud.vexedCount}
              powerCooldowns={hud.powerCooldowns}
              hasEligibleOverVexTower={hud.hasEligibleOverVexTower}
              activePowerMode={activePowerMode}
              onTriggerPower={handleTriggerPower}
            />
          </div>
          {selectedTower ? (
            <TowerInspector
              tower={selectedTower}
              cash={hud.cash}
              effectiveFireRate={selectedTowerRate}
              effectiveRange={selectedTowerRange}
              chemistryLinks={selectedTowerLinks}
              onUpgrade={handleUpgradeTower}
              onEvolve={handleEvolveTower}
              onSetTargeting={handleSetTargeting}
              onSell={handleSellTower}
              onClose={() => {
                setSelectedTowerId(null);
                setSelectedTower(null);
                setSelectedTowerLinks([]);
              }}
            />
          ) : null}
        </>
      ) : null}
      {showStartOverlay ? (
        <StartOverlay
          initialSeed={hud.seed}
          bestRun={bestRun}
          onStartRun={handleStartRun}
        />
      ) : null}
      {!showStartOverlay && (hud.status === 'VICTORY' || hud.status === 'DEFEAT') ? (
        <RunEndModal
          status={hud.status}
          seed={hud.seed}
          currentWave={hud.currentWave}
          maxWaves={hud.maxWaves}
          hp={hud.hp}
          maxHp={hud.maxHp}
          stats={hud.stats}
          isNewRecord={isNewRecord}
          onRetrySameSeed={handleRetrySameSeed}
          onNewRandomSeed={handleNewRandomSeed}
          onMainMenu={handleMainMenu}
        />
      ) : null}
    </main>
  );
}
