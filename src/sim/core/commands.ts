import type { SimSpeed } from '../state/types';

export type Command =
  | { type: 'SET_PAUSE'; paused: boolean }
  | { type: 'TOGGLE_PAUSE' }
  | { type: 'SET_SPEED'; speed: SimSpeed }
  | { type: 'TOGGLE_SPEED' }
  | { type: 'TRIGGER_TITHE'; boardIndex?: number }
  | { type: 'CALL_WAVE_EARLY'; boardIndex?: number }
  | { type: 'DEBUG_SMITE_ENEMY'; boardIndex?: number; enemyId: string; damage?: number }
  | { type: 'RESTART_MATCH'; seed?: number };
