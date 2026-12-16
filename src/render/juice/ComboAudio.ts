import type { SimEvent } from '../../sim/core/events';

export const AUDIO_PREFS_STORAGE_KEY = 'vexed_audio_prefs';
export const DEFAULT_AUDIO_VOLUME = 0.45;
const MIN_THROTTLE_MS = 45;
const COMBO_WINDOW_SEC = 1.2;

// 16-step D-minor pentatonic scale (D4 -> D7)
const D_MINOR_PENTATONIC_HZ = [
  293.66, 349.23, 392.0, 440.0, 523.25, 587.33, 698.46, 783.99, 880.0, 1046.5,
  1174.66, 1396.91, 1567.98, 1760.0, 2093.0, 2349.32,
] as const;

interface AudioPrefs {
  muted: boolean;
  volume: number;
}

function loadPrefs(): AudioPrefs {
  if (typeof window === 'undefined') {
    return { muted: false, volume: DEFAULT_AUDIO_VOLUME };
  }
  try {
    const raw = window.localStorage.getItem(AUDIO_PREFS_STORAGE_KEY);
    if (!raw) return { muted: false, volume: DEFAULT_AUDIO_VOLUME };
    const parsed = JSON.parse(raw) as Partial<AudioPrefs>;
    const vol =
      typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
        ? Math.min(1, Math.max(0, parsed.volume))
        : DEFAULT_AUDIO_VOLUME;
    return {
      muted: Boolean(parsed.muted),
      volume: vol,
    };
  } catch {
    return { muted: false, volume: DEFAULT_AUDIO_VOLUME };
  }
}

function savePrefs(prefs: AudioPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AUDIO_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

export class ComboAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private prefs: AudioPrefs;
  private comboStep = 0;
  private lastComboTimeSec = -999;
  private readonly lastEventMs = new Map<string, number>();

  constructor() {
    this.prefs = loadPrefs();
  }

  isMuted(): boolean {
    return this.prefs.muted;
  }

  getVolume(): number {
    return this.prefs.volume;
  }

  setMuted(muted: boolean): void {
    this.prefs.muted = muted;
    savePrefs(this.prefs);
    this.syncMasterGain();
  }

  toggleMuted(): boolean {
    this.setMuted(!this.prefs.muted);
    return this.prefs.muted;
  }

  setVolume(volume: number): void {
    this.prefs.volume = Math.min(1, Math.max(0, volume));
    savePrefs(this.prefs);
    this.syncMasterGain();
  }

  unlock(): void {
    const Ctor = getAudioContextConstructor();
    if (!Ctor) return;

    if (!this.ctx) {
      try {
        const ctx = new Ctor();
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -14;
        compressor.knee.value = 18;
        compressor.ratio.value = 6;
        compressor.attack.value = 0.003;
        compressor.release.value = 0.12;

        const master = ctx.createGain();
        master.gain.value = this.prefs.muted ? 0 : this.prefs.volume;

        compressor.connect(master);
        master.connect(ctx.destination);

        this.ctx = ctx;
        this.compressor = compressor;
        this.masterGain = master;
        this.noiseBuffer = this.buildNoiseBuffer(ctx);
      } catch {
        return;
      }
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
  }

  resetCombo(): void {
    this.comboStep = 0;
    this.lastComboTimeSec = -999;
  }

  handleEvents(events: readonly SimEvent[]): void {
    if (events.length === 0 || this.prefs.muted) return;
    if (!this.ctx || this.ctx.state !== 'running') return;

    for (const ev of events) {
      switch (ev.type) {
        case 'MATCH_RESTARTED':
          this.resetCombo();
          break;
        case 'ENEMY_KILLED': {
          this.advanceCombo();
          if (!this.shouldPlay('ENEMY_KILLED')) break;
          const freq = D_MINOR_PENTATONIC_HZ[this.comboStep] ?? 293.66;
          this.playTone(freq, 'triangle', 0.09, 0.14, 1.03);
          if (ev.enemyType === 'GILDED_HUSK' || ev.enemyType === 'VEXED_WARDEN') {
            this.playSubDrop(130, 42, 0.38, 0.32);
            this.playTone(587.33, 'sawtooth', 0.25, 0.12);
          }
          break;
        }
        case 'ENEMY_DAMAGED': {
          if (ev.isVexCrit && ev.shieldDamage + ev.hpDamage >= 6) {
            if (!this.shouldPlay('VEX_CRIT')) break;
            this.playTone(1046.5, 'sine', 0.06, 0.08, 1.15);
          }
          break;
        }
        case 'VEX_DETONATED': {
          this.advanceCombo();
          if (!this.shouldPlay('VEX_DETONATED')) break;
          this.playSubDrop(160, 58, 0.2, 0.2);
          this.playTone(D_MINOR_PENTATONIC_HZ[this.comboStep] ?? 440, 'sine', 0.12, 0.1);
          break;
        }
        case 'CHEMISTRY_PROC': {
          if (!this.shouldPlay('CHEMISTRY_PROC')) break;
          this.playTone(587.33, 'sine', 0.12, 0.12);
          this.playTone(880.0, 'triangle', 0.16, 0.1, 1.0, 0.045);
          break;
        }
        case 'POWER_ACTIVATED': {
          if (!this.shouldPlay(`POWER_${ev.power}`)) break;
          if (ev.power === 'OVER_VEX') {
            this.playSweep(293.66, 880, 'sawtooth', 0.24, 0.16);
          } else if (ev.power === 'RIFT_SHACKLE') {
            this.playTone(440, 'triangle', 0.2, 0.15);
            this.playTone(659.25, 'sine', 0.24, 0.12, 0.96, 0.04);
          } else if (ev.power === 'CATACLYSM') {
            this.playSubDrop(145, 36, 0.45, 0.36);
            this.playTone(293.66, 'sawtooth', 0.32, 0.14);
            this.playTone(440.0, 'triangle', 0.36, 0.14, 1.0, 0.03);
          }
          break;
        }
        case 'TOWER_OVERHEATED': {
          if (!this.shouldPlay('TOWER_OVERHEATED')) break;
          this.playSteamHiss(0.24, 0.15);
          break;
        }
        case 'ECO_TICK': {
          if (!this.shouldPlay('ECO_TICK')) break;
          this.playTone(1174.66, 'sine', 0.06, 0.08);
          this.playTone(1567.98, 'sine', 0.09, 0.09, 1.0, 0.055);
          break;
        }
        case 'TOWER_PLACED': {
          if (!this.shouldPlay('TOWER_PLACED')) break;
          this.playSubDrop(210, 95, 0.08, 0.18);
          this.playTone(392.0, 'triangle', 0.07, 0.1);
          break;
        }
        case 'TOWER_UPGRADED': {
          if (!this.shouldPlay('TOWER_UPGRADED')) break;
          this.playTone(440.0, 'triangle', 0.09, 0.11);
          this.playTone(587.33, 'triangle', 0.14, 0.12, 1.0, 0.06);
          break;
        }
        case 'TOWER_EVOLVED': {
          if (!this.shouldPlay('TOWER_EVOLVED')) break;
          this.playTone(293.66, 'triangle', 0.28, 0.16);
          this.playTone(440.0, 'triangle', 0.28, 0.15, 1.0, 0.07);
          this.playTone(587.33, 'sawtooth', 0.32, 0.13, 1.0, 0.14);
          this.playTone(880.0, 'sine', 0.36, 0.14, 1.0, 0.21);
          break;
        }
        case 'CONTRACT_ACCEPTED': {
          if (!this.shouldPlay('CONTRACT_ACCEPTED')) break;
          this.playSweep(146.83, 196.0, 'sawtooth', 0.32, 0.18);
          this.playTone(220.0, 'triangle', 0.34, 0.14, 1.0, 0.05);
          break;
        }
        case 'ENEMY_LEAKED': {
          if (!this.shouldPlay('ENEMY_LEAKED')) break;
          this.playSubDrop(110, 40, 0.22, 0.28);
          break;
        }
        case 'MATCH_ENDED': {
          if (!this.shouldPlay('MATCH_ENDED')) break;
          if (ev.status === 'VICTORY') {
            this.playTone(293.66, 'triangle', 0.22, 0.16);
            this.playTone(440.0, 'triangle', 0.22, 0.16, 1.0, 0.11);
            this.playTone(587.33, 'triangle', 0.26, 0.18, 1.0, 0.22);
            this.playTone(880.0, 'sine', 0.45, 0.2, 1.0, 0.34);
          } else {
            this.playTone(293.66, 'sawtooth', 0.25, 0.15);
            this.playTone(261.63, 'sawtooth', 0.25, 0.15, 1.0, 0.16);
            this.playTone(196.0, 'sawtooth', 0.45, 0.18, 0.94, 0.32);
          }
          break;
        }
      }
    }
  }

  destroy(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
      this.masterGain = null;
      this.compressor = null;
      this.noiseBuffer = null;
    }
  }

  private syncMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const target = this.prefs.muted ? 0 : this.prefs.volume;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
  }

  private advanceCombo(): void {
    const nowSec =
      typeof performance !== 'undefined' ? performance.now() / 1000 : Date.now() / 1000;
    if (nowSec - this.lastComboTimeSec <= COMBO_WINDOW_SEC) {
      this.comboStep = Math.min(D_MINOR_PENTATONIC_HZ.length - 1, this.comboStep + 1);
    } else {
      this.comboStep = 0;
    }
    this.lastComboTimeSec = nowSec;
  }

  private shouldPlay(key: string): boolean {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const prev = this.lastEventMs.get(key) ?? -9999;
    if (nowMs - prev < MIN_THROTTLE_MS) return false;
    this.lastEventMs.set(key, nowMs);
    return true;
  }

  private playTone(
    freqHz: number,
    type: OscillatorType,
    durationSec: number,
    gainPeak: number,
    endPitchMult = 1.0,
    delaySec = 0,
  ): void {
    if (!this.ctx || !this.compressor) return;
    const start = this.ctx.currentTime + delaySec;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqHz, start);
    if (endPitchMult !== 1.0) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, freqHz * endPitchMult),
        start + durationSec,
      );
    }

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(gainPeak, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

    osc.connect(gain);
    gain.connect(this.compressor);
    osc.start(start);
    osc.stop(start + durationSec + 0.02);
  }

  private playSweep(
    startHz: number,
    endHz: number,
    type: OscillatorType,
    durationSec: number,
    gainPeak: number,
  ): void {
    if (!this.ctx || !this.compressor) return;
    const start = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(startHz, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endHz), start + durationSec);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(gainPeak, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

    osc.connect(gain);
    gain.connect(this.compressor);
    osc.start(start);
    osc.stop(start + durationSec + 0.02);
  }

  private playSubDrop(
    startHz: number,
    endHz: number,
    durationSec: number,
    gainPeak: number,
  ): void {
    this.playSweep(startHz, endHz, 'sine', durationSec, gainPeak);
  }

  private buildNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.3);
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let seed = 0x9e3779b9;
    for (let i = 0; i < length; i += 1) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      data[i] = (seed / 0x100000000) * 2 - 1;
    }
    return buf;
  }

  private playSteamHiss(durationSec: number, gainPeak: number): void {
    if (!this.ctx || !this.compressor || !this.noiseBuffer) return;
    const start = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2400, start);
    filter.frequency.exponentialRampToValueAtTime(900, start + durationSec);
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(gainPeak, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.compressor);
    src.start(start);
    src.stop(start + durationSec + 0.02);
  }
}
