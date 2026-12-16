export type MusicTrackMode = 'MENU' | 'BATTLE' | 'NONE';

const CROSSFADE_SEC = 0.7;

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/**
 * Synthesizes a 100% seamless loopable stereo AudioBuffer in D minor:
 * - MENU: Dreamy dark-ambient detuned Opium pads + warm saturated 808 sub + ghostly arp
 * - BATTLE: 128 BPM dark-ambient synth chords + punchy 808 sub glides + trap/jungle pulse
 */
function buildProceduralTrackBuffer(
  ctx: AudioContext,
  mode: 'MENU' | 'BATTLE',
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const durationSec = mode === 'MENU' ? 8.0 : 7.5; // 4 bars @120 BPM or 4 bars @128 BPM
  const totalSamples = Math.floor(sampleRate * durationSec);
  const buffer = ctx.createBuffer(2, totalSamples, sampleRate);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);

  // D minor progression: Dm9 -> Bbmaj7 -> Gm7 -> A7sus4
  const chordSet = [
    [146.83, 220.0, 261.63, 329.63], // Dm9
    [116.54, 174.61, 220.0, 293.66], // Bbmaj7
    [98.0, 146.83, 174.61, 233.08], // Gm7
    [110.0, 164.81, 196.0, 293.66], // A7sus4
  ] as const;
  const bassRoots = [36.71, 29.14, 49.0, 55.0] as const; // D1, Bb0, G1, A1
  const arpNotes = [587.33, 659.25, 698.46, 880.0, 698.46, 659.25, 523.25, 440.0] as const;

  const twoPi = Math.PI * 2;
  const bars = 4;
  const barDur = durationSec / bars;
  const stepDur = mode === 'MENU' ? durationSec / 16 : durationSec / 32;

  let lpStateL = 0;
  let lpStateR = 0;
  let noiseSeed = mode === 'MENU' ? 0x1a2b3c4d : 0x7f4a7c15;

  const nextNoise = (): number => {
    noiseSeed = (noiseSeed * 1664525 + 1013904223) >>> 0;
    return (noiseSeed / 0x100000000) * 2 - 1;
  };

  // Helper returning integer-cycle frequency over durationSec so phase wraps seamlessly at loop end
  const quantizeCycle = (freq: number): number =>
    Math.max(1, Math.round(freq * durationSec)) / durationSec;

  for (let i = 0; i < totalSamples; i += 1) {
    const t = i / sampleRate;
    const barFloat = t / barDur;
    const barIdx = Math.min(bars - 1, Math.floor(barFloat));
    const barPhase = barFloat - barIdx;

    // Smooth cross-bar chord envelope (no click on chord swap)
    const chordEnv =
      Math.min(1, barPhase / 0.08) * Math.min(1, (1 - barPhase) / 0.08);

    const chord = chordSet[barIdx]!;
    let padL = 0;
    let padR = 0;
    for (let n = 0; n < chord.length; n += 1) {
      const f = quantizeCycle(chord[n]!);
      const detune = (n % 2 === 0 ? 1 : -1) * (1 / durationSec);
      const wL = Math.sin(twoPi * (f + detune) * t);
      const wR = Math.sin(twoPi * (f - detune) * t);
      const harm = 0.28 * Math.sin(twoPi * f * 2 * t);
      padL += wL + harm;
      padR += wR + harm;
    }
    padL = (padL / chord.length) * (0.24 + 0.14 * chordEnv);
    padR = (padR / chord.length) * (0.24 + 0.14 * chordEnv);

    // Subtle shimmer arp
    const stepFloat = t / stepDur;
    const stepIdx = Math.floor(stepFloat);
    const stepPos = stepFloat - stepIdx;
    const arpFreq = quantizeCycle(arpNotes[stepIdx % arpNotes.length]!);
    const arpEnv = Math.exp(-stepPos * (mode === 'MENU' ? 4.5 : 7.5)) * (1 - Math.exp(-stepPos * 45));
    const arpSig =
      Math.sin(twoPi * arpFreq * t) * arpEnv * (mode === 'MENU' ? 0.065 : 0.055);
    const arpPan = 0.5 + 0.35 * Math.sin(twoPi * (1 / durationSec) * t);

    // Warm distorted 808 Sub-Bass
    const bassFreq = quantizeCycle(bassRoots[barIdx]!);
    let sub808 = 0;
    if (mode === 'MENU') {
      const pulse = 0.65 + 0.35 * Math.sin(twoPi * (barFloat * 0.5));
      const rawSub =
        Math.sin(twoPi * bassFreq * t) + 0.35 * Math.sin(twoPi * bassFreq * 2 * t);
      sub808 = Math.tanh(rawSub * 1.4) * 0.24 * pulse;
    } else {
      // 808 kick/sub hits on beats 0, 1.5, 2.5 inside each bar
      const beatInBar = barPhase * 4;
      const subHitPos =
        beatInBar < 1.5
          ? beatInBar
          : beatInBar < 2.5
            ? beatInBar - 1.5
            : beatInBar - 2.5;
      const pitchEnv = Math.exp(-subHitPos * 14);
      const env808 = Math.exp(-subHitPos * 2.4) * (1 - Math.exp(-subHitPos * 120));
      const rawSub =
        Math.sin(twoPi * bassFreq * t + pitchEnv * 2.2) +
        0.3 * Math.sin(twoPi * bassFreq * 2 * t);
      sub808 = Math.tanh(rawSub * 2.1) * 0.34 * env808;
    }

    // Battle percussion (hi-hat pulse + crisp snare on beats 1 & 3)
    let perc = 0;
    if (mode === 'BATTLE') {
      const beatInBar = barPhase * 4;
      const hatPos = (beatInBar * 4) % 1; // 16th notes
      const hatEnv = Math.exp(-hatPos * 24);
      const n = nextNoise();
      perc += n * hatEnv * 0.045;

      // Snare on beat 2 & beat 4 (0-indexed: 1.0 and 3.0 -> half-time/trap feel on 2.0)
      const snareDist = Math.abs(beatInBar - 2.0);
      if (snareDist < 0.25) {
        const snareEnv = Math.exp(-snareDist * 18);
        perc += (n * 0.65 + Math.sin(twoPi * quantizeCycle(185) * t) * 0.35) * snareEnv * 0.16;
      }
    }

    const rawL = padL * 0.72 + arpSig * (1 - arpPan) + sub808 + perc;
    const rawR = padR * 0.72 + arpSig * arpPan + sub808 + perc;

    // Gentle analog lowpass smoothing on pads
    const lpCoeff = mode === 'MENU' ? 0.22 : 0.38;
    lpStateL += (rawL - lpStateL) * lpCoeff;
    lpStateR += (rawR - lpStateR) * lpCoeff;

    left[i] = Math.tanh((lpStateL + sub808 * 0.35) * 1.15) * 0.65;
    right[i] = Math.tanh((lpStateR + sub808 * 0.35) * 1.15) * 0.65;
  }

  return buffer;
}

export class MusicPlayer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  private menuBuffer: AudioBuffer | null = null;
  private battleBuffer: AudioBuffer | null = null;
  private menuSource: AudioBufferSourceNode | null = null;
  private battleSource: AudioBufferSourceNode | null = null;
  private menuGain: GainNode | null = null;
  private battleGain: GainNode | null = null;

  private mode: MusicTrackMode = 'NONE';
  private volume = 0.45;
  private muted = false;
  private customLoadStarted = false;

  setVolume(volume: number): void {
    this.volume = Math.min(1, Math.max(0, volume));
    this.syncMasterGain();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncMasterGain();
  }

  setMode(mode: MusicTrackMode): void {
    if (this.mode === mode) return;
    this.mode = mode;
    this.applyCrossfade();
  }

  unlock(): void {
    const Ctor = getAudioContextConstructor();
    if (!Ctor) return;

    if (!this.ctx) {
      try {
        const ctx = new Ctor();
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -16;
        compressor.knee.value = 18;
        compressor.ratio.value = 4;
        compressor.attack.value = 0.008;
        compressor.release.value = 0.2;

        const master = ctx.createGain();
        master.gain.value = this.muted ? 0 : this.volume;

        const menuGain = ctx.createGain();
        menuGain.gain.value = 0;
        const battleGain = ctx.createGain();
        battleGain.gain.value = 0;

        menuGain.connect(compressor);
        battleGain.connect(compressor);
        compressor.connect(master);
        master.connect(ctx.destination);

        this.ctx = ctx;
        this.masterGain = master;
        this.menuGain = menuGain;
        this.battleGain = battleGain;

        this.menuBuffer = buildProceduralTrackBuffer(ctx, 'MENU');
        this.battleBuffer = buildProceduralTrackBuffer(ctx, 'BATTLE');
        this.startLoops();
        this.applyCrossfade();
        void this.tryLoadCustomMp3s();
      } catch {
        return;
      }
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
  }

  destroy(): void {
    this.stopSource(this.menuSource);
    this.stopSource(this.battleSource);
    this.menuSource = null;
    this.battleSource = null;
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
      this.masterGain = null;
      this.menuGain = null;
      this.battleGain = null;
      this.menuBuffer = null;
      this.battleBuffer = null;
    }
  }

  private stopSource(src: AudioBufferSourceNode | null): void {
    if (!src) return;
    try {
      src.stop();
      src.disconnect();
    } catch {
      // Ignore already-stopped nodes
    }
  }

  private startLoops(): void {
    if (!this.ctx || !this.menuGain || !this.battleGain) return;

    this.stopSource(this.menuSource);
    this.stopSource(this.battleSource);

    if (this.menuBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.menuBuffer;
      src.loop = true;
      src.connect(this.menuGain);
      src.start();
      this.menuSource = src;
    }

    if (this.battleBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.battleBuffer;
      src.loop = true;
      src.connect(this.battleGain);
      src.start();
      this.battleSource = src;
    }
  }

  private async tryLoadCustomMp3s(): Promise<void> {
    if (this.customLoadStarted || !this.ctx || typeof fetch !== 'function') return;
    this.customLoadStarted = true;

    const loadOne = async (url: string): Promise<AudioBuffer | null> => {
      if (!this.ctx) return null;
      try {
        const res = await fetch(url);
        if (!res.ok) return null;
        const ct = res.headers.get('content-type') ?? '';
        if (ct.includes('text/html')) return null;
        const arr = await res.arrayBuffer();
        if (arr.byteLength < 1024 || !this.ctx) return null;
        return await this.ctx.decodeAudioData(arr);
      } catch {
        return null;
      }
    };

    const [customMenu, customBattle] = await Promise.all([
      loadOne('/music/menu.mp3'),
      loadOne('/music/battle.mp3'),
    ]);

    if (!this.ctx) return;

    let swapped = false;
    if (customMenu) {
      this.menuBuffer = customMenu;
      swapped = true;
    }
    if (customBattle) {
      this.battleBuffer = customBattle;
      swapped = true;
    }

    if (swapped) {
      this.startLoops();
    }
  }

  private syncMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const target = this.muted ? 0 : this.volume;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.03);
  }

  private applyCrossfade(): void {
    if (!this.ctx || !this.menuGain || !this.battleGain) return;
    const now = this.ctx.currentTime;
    const tau = CROSSFADE_SEC / 3;
    const menuTarget = this.mode === 'MENU' ? 1 : 0;
    const battleTarget = this.mode === 'BATTLE' ? 1 : 0;

    this.menuGain.gain.cancelScheduledValues(now);
    this.menuGain.gain.setTargetAtTime(menuTarget, now, tau);
    this.battleGain.gain.cancelScheduledValues(now);
    this.battleGain.gain.setTargetAtTime(battleTarget, now, tau);
  }
}
