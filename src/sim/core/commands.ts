import type { SimSpeed } from '../state/types';

export type Command =
  | { type: 'SET_PAUSE'; paused: boolean }
  | { type: 'TOGGLE_PAUSE' }
  | { type: 'SET_SPEED'; speed: SimSpeed }
  | { type: 'TOGGLE_SPEED' };
