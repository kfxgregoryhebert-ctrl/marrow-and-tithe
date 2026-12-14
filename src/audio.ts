// Sound, generated in the browser with the Web Audio API: no sound files to load or license.
// A low drone under everything, the Sleeper's slow heartbeat, and short effects for what happens.
// Browsers only allow sound after the player's first click or tap, so nothing plays until then.

export type Sfx = 'ui' | 'move' | 'hit' | 'strike' | 'death' | 'fall' | 'quiet' | 'spasm' | 'crack' | 'ichor' | 'heal' | 'spawn' | 'win' | 'lose' | 'page' | 'beat';

const SETTINGS_KEY = 'marrow-and-tithe/settings';

export interface Settings {
  sound: boolean;
  /** The battle guide has been finished or skipped. */
  guideDone: boolean;
  /** Pixel-art sample sprites and tiles, or the original drawn art. */
  art: 'pixel' | 'classic';
  /** How fast battle animations play. */
  speed: 'normal' | 'fast' | 'slow';
  /** First-time tips already shown and dismissed. */
  tips?: string[];
  /** Classes opened by the story in any company on this browser: offered among the first three of later companies. */
  classes?: string[];
  /** Sound level, 0–100 (default 80). */
  volume?: number;
  /** 'reduce' calms the page's own motion; 'system' follows the device's setting. */
  motion?: 'system' | 'reduce';
  /** How large the page's text and controls are drawn. */
  textSize?: 'normal' | 'large' | 'larger';
}

export function loadSettings(): Settings {
  try {
    return { sound: true, guideDone: false, art: 'pixel', speed: 'normal', ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') };
  } catch {
    return { sound: true, guideDone: false, art: 'pixel', speed: 'normal' };
  }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable: settings last for this visit only */
  }
}

class Audio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private fx!: GainNode;
  private noise!: AudioBuffer;
  private beatTimer: number | null = null;
  private droneOn = false;
  enabled = true;
  /** 0–1: the level the master gain sits at while sound is on. */
  private level = 0.8;

  private gainNow(): number {
    return this.enabled ? this.level : 0;
  }

  /** Set the sound level, 0–100. */
  setVolume(v: number): void {
    this.level = Math.max(0, Math.min(100, v)) / 100;
    if (this.ctx) this.master.gain.setTargetAtTime(this.gainNow(), this.ctx.currentTime, 0.05);
  }

  /** Call from a click or tap: creates the audio context the first time. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
    } catch {
      return;
    }
    const c = this.ctx;
    this.master = c.createGain();
    this.master.gain.value = this.gainNow();
    this.master.connect(c.destination);
    this.music = c.createGain();
    this.music.gain.value = 0.32;
    this.music.connect(this.master);
    this.fx = c.createGain();
    this.fx.gain.value = 0.6;
    this.fx.connect(this.master);
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.startDrone();
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (this.ctx) this.master.gain.setTargetAtTime(this.gainNow(), this.ctx.currentTime, 0.1);
  }

  // ---- Music ----------------------------------------------------------------

  private startDrone(): void {
    const c = this.ctx!;
    if (this.droneOn) return;
    this.droneOn = true;
    // Body: two detuned low saws under a slowly breathing low-pass filter.
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 220;
    filter.Q.value = 2;
    const lfo = c.createOscillator();
    lfo.frequency.value = 0.05;
    const lfoGain = c.createGain();
    lfoGain.gain.value = 90;
    lfo.connect(lfoGain).connect(filter.frequency);
    lfo.start();
    for (const f of [55, 55.35, 82.6]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      const g = c.createGain();
      g.gain.value = f > 80 ? 0.05 : 0.12;
      o.connect(g).connect(filter);
      o.start();
    }
    filter.connect(this.music);
    // A faint minor pad above it, swelling in and out.
    const pad = c.createGain();
    pad.gain.value = 0;
    const swell = c.createOscillator();
    swell.frequency.value = 0.03;
    const swellGain = c.createGain();
    swellGain.gain.value = 0.035;
    swell.connect(swellGain).connect(pad.gain);
    swell.start();
    for (const f of [220, 261.6, 329.6]) {
      const o = c.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f;
      o.detune.value = (Math.random() - 0.5) * 12;
      o.connect(pad);
      o.start();
    }
    const padFilter = c.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 900;
    pad.connect(padFilter).connect(this.music);
    this.heartbeat(38);
  }

  /** The Sleeper's heartbeat, in beats per minute. It slows as the story goes on. */
  heartbeat(bpm: number): void {
    if (this.beatTimer !== null) window.clearInterval(this.beatTimer);
    const beat = () => {
      if (!this.ctx || !this.enabled) return;
      const t = this.ctx.currentTime + 0.05;
      this.thump(t, 52, 0.5);
      this.thump(t + 0.28, 44, 0.32);
    };
    beat();
    this.beatTimer = window.setInterval(beat, 60000 / bpm);
  }

  private thump(t: number, freq: number, level: number): void {
    const c = this.ctx!;
    const o = c.createOscillator();
    o.frequency.setValueAtTime(freq * 1.6, t);
    o.frequency.exponentialRampToValueAtTime(freq, t + 0.12);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(level, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g).connect(this.music);
    o.start(t);
    o.stop(t + 0.4);
  }

  // ---- Effects --------------------------------------------------------------

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, level: number, delay = 0): void {
    const c = this.ctx!;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(level, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.fx);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private hiss(filterType: BiquadFilterType, f0: number, f1: number, dur: number, level: number, delay = 0): void {
    const c = this.ctx!;
    const t = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = filterType;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(level, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.fx);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  play(s: Sfx): void {
    if (!this.ctx || !this.enabled) return;
    switch (s) {
      case 'ui':
        return this.tone('triangle', 1400, 900, 0.05, 0.12);
      case 'page':
        return this.hiss('bandpass', 2500, 1200, 0.18, 0.12);
      case 'move':
        return this.tone('sine', 140, 70, 0.09, 0.25);
      case 'hit':
        this.hiss('bandpass', 1100, 400, 0.14, 0.5);
        return this.tone('sine', 120, 50, 0.16, 0.5);
      case 'strike':
        return this.hiss('bandpass', 700, 300, 0.12, 0.35);
      case 'death':
        return this.tone('sawtooth', 260, 55, 0.6, 0.18);
      case 'fall':
        this.hiss('bandpass', 1600, 150, 0.8, 0.35);
        this.tone('sine', 300, 40, 0.8, 0.15);
        // The thud, a long way down.
        return this.tone('sine', 70, 32, 0.35, 0.3, 0.62);
      case 'quiet':
        this.tone('sine', 880, 620, 0.9, 0.08);
        return this.tone('sine', 885, 625, 0.9, 0.06, 0.02);
      case 'spasm':
        this.hiss('lowpass', 200, 60, 1.4, 0.9);
        return this.tone('sine', 48, 30, 1.4, 0.6);
      case 'crack':
        for (let i = 0; i < 4; i++) this.hiss('highpass', 3000, 2000, 0.04, 0.2, i * 0.07);
        return;
      case 'ichor':
        this.tone('sine', 1046, 1040, 1.1, 0.12);
        return this.tone('sine', 1568, 1560, 0.9, 0.06);
      case 'heal':
        return this.tone('triangle', 520, 780, 0.35, 0.12);
      case 'spawn':
        this.hiss('lowpass', 400, 120, 0.5, 0.4);
        return this.tone('sawtooth', 70, 90, 0.5, 0.08);
      case 'win':
        // One low bell, left to ring out.
        this.tone('sine', 98, 97, 3.2, 0.32);
        this.tone('sine', 196, 195, 2.6, 0.16);
        this.tone('sine', 293.7, 292, 1.8, 0.07);
        return this.tone('triangle', 466, 464, 1.2, 0.04);
      case 'beat':
        // The Sleeper's heart, once a round: lub, dub.
        this.tone('sine', 64, 40, 0.28, 0.32);
        return this.tone('sine', 58, 36, 0.24, 0.2, 0.3);
      case 'lose':
        // The heartbeat, twice, then nothing.
        for (const [t, l] of [[0, 0.6], [0.28, 0.4], [1.4, 0.35], [1.68, 0.2]] as const) this.tone('sine', 80, 38, 0.4, l, t);
        return;
    }
  }
}

export const sound = new Audio();
