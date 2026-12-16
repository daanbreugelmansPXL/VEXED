import type { SimSpeed } from '../state/types';

export type SimEvent =
  | { type: 'TICK_ADVANCED'; tick: number }
  | {
      type: 'WALKER_LOOPED';
      boardIndex: number;
      entityId: string;
      loopCount: number;
      tick: number;
    }
  | { type: 'PAUSE_CHANGED'; paused: boolean; tick: number }
  | { type: 'SPEED_CHANGED'; speed: SimSpeed; tick: number };
