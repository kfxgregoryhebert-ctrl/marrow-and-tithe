// Sound, generated in the browser with the Web Audio API: no sound files to load or license.
// A low drone under everything, the Sleeper's slow heartbeat, and short effects for what happens.
// Browsers only allow sound after the player's first click or tap, so nothing plays until then.

export type Sfx = 'ui' | 'move' | 'hit' | 'strike' | 'death' | 'fall' | 'quiet' | 'spasm' | 'crack' | 'ichor' | 'heal' | 'spawn' | 'win' | 'lose' | 'page' | 'beat' | 'bone' | 'leech' | 'chain' | 'gun' | 'chalk' | 'lamp' | 'bell' | 'steal' | 'split' | 'tick' | 'quill' | 'scrape' | 'seal' | 'march' | 'chapter';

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
  /** Music and effects, each 0–100 of the overall level (default 100). */
  music?: number;
  effects?: number;
  /** Battle keys the player changed (see keys.ts). */
  keys?: Record<string, string>;
  /** 'reduce' calms the page's own motion; 'system' follows the device's setting. */
  motion?: 'system' | 'reduce';
  /** How fast story pages write themselves out. */
  textSpeed?: 'slow' | 'normal' | 'instant';
  /** How often the company speaks up in battle. */
  chatter?: 'on' | 'less' | 'off';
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

/** A voice for a score's tune: how it sounds, how often it plays, and the motif it walks (scale degrees). */
interface Tune {
  wave: OscillatorType;
  octave: number;
  level: number;
  attack: number;
  decay: number;
  every: [number, number];
  motif: number[];
  ring?: boolean;
}

interface Score {
  /** The drone's root, in Hz. */
  root: number;
  /** The scale the tune moves in, as semitones above the root. */
  scale: number[];
  drone: { wave: OscillatorType; voices: number[]; cutoff: number; level: number };
  pad: { wave: OscillatorType; voices: number[]; cutoff: number; level: number; swell: number };
  tune: Tune;
  air?: { freq: number; level: number };
}

export type ScoreName = 'gate' | 'flesh' | 'ledges' | 'holdfast' | 'gallery' | 'road' | 'shrine';

const MINOR = [0, 2, 3, 5, 7, 8, 10];
const PENTA = [0, 3, 5, 7, 10];

/** The music of each place. The gate's is also the title's. */
const SCORES: Record<ScoreName, Score> = {
  // Lantern Gate: the Church's bell over a cold, still square.
  gate: {
    root: 36.7, scale: MINOR,
    drone: { wave: 'sawtooth', voices: [0, 0.1, 7], cutoff: 200, level: 0.1 },
    pad: { wave: 'triangle', voices: [0, 3, 7], cutoff: 800, level: 0.03, swell: 0.03 },
    tune: { wave: 'sine', octave: 3, level: 0.07, attack: 0.01, decay: 4.5, every: [5, 9], motif: [0, 0, 4, 3], ring: true },
  },
  // The default, for any board without a place of its own.
  flesh: {
    root: 55, scale: MINOR,
    drone: { wave: 'sawtooth', voices: [0, 0.1, 7], cutoff: 220, level: 0.12 },
    pad: { wave: 'triangle', voices: [12, 15, 19], cutoff: 900, level: 0.035, swell: 0.03 },
    tune: { wave: 'triangle', octave: 2, level: 0.05, attack: 0.02, decay: 1.6, every: [2.5, 5], motif: [0, 2, 4, 3, 2] },
  },
  // The tapping ledges: drips in the dark, high and quick, over a low hum.
  ledges: {
    root: 55, scale: PENTA,
    drone: { wave: 'sawtooth', voices: [0, 0.12], cutoff: 180, level: 0.12 },
    pad: { wave: 'triangle', voices: [12, 19], cutoff: 700, level: 0.025, swell: 0.04 },
    tune: { wave: 'sine', octave: 4, level: 0.05, attack: 0.005, decay: 0.5, every: [0.8, 3], motif: [4, 2, 5, 3, 1, 4, 0] },
    air: { freq: 500, level: 0.012 },
  },
  // Coyle's holdfast: a slow plucked march, wood and stone.
  holdfast: {
    root: 49, scale: [0, 2, 3, 5, 7, 8, 11],
    drone: { wave: 'sawtooth', voices: [0, 7, 0.1], cutoff: 260, level: 0.1 },
    pad: { wave: 'triangle', voices: [0, 3, 7, 11], cutoff: 700, level: 0.025, swell: 0.05 },
    tune: { wave: 'triangle', octave: 2, level: 0.07, attack: 0.005, decay: 0.9, every: [1.1, 1.4], motif: [0, 0, 4, 3, 2, 1, 2, 0] },
  },
  // The deep path among the Quieted: glass, whole tones, almost nothing.
  gallery: {
    root: 41.2, scale: [0, 2, 4, 6, 8, 10],
    drone: { wave: 'sine', voices: [0, 0.3, 6], cutoff: 300, level: 0.13 },
    pad: { wave: 'sine', voices: [24, 28, 30], cutoff: 2400, level: 0.02, swell: 0.02 },
    tune: { wave: 'sine', octave: 4, level: 0.04, attack: 0.3, decay: 3.5, every: [4, 9], motif: [0, 3, 1, 4], ring: true },
    air: { freq: 1800, level: 0.006 },
  },
  // The road: wind across the open Limb, a wandering dorian line.
  road: {
    root: 41.2, scale: [0, 2, 3, 5, 7, 9, 10],
    drone: { wave: 'sawtooth', voices: [0, 7.05], cutoff: 240, level: 0.09 },
    pad: { wave: 'triangle', voices: [12, 14, 19], cutoff: 1000, level: 0.03, swell: 0.035 },
    tune: { wave: 'triangle', octave: 3, level: 0.05, attack: 0.04, decay: 1.4, every: [1.4, 3.2], motif: [0, 2, 4, 5, 4, 2, 1, 0] },
    air: { freq: 400, level: 0.02 },
  },
  // The Chalk Mother's shrine: a choir of the Quieted, a falling half-step, over a very low root.
  shrine: {
    root: 34.6, scale: [0, 1, 3, 5, 7, 8, 10],
    drone: { wave: 'sawtooth', voices: [0, 0.15, 7, 12.1], cutoff: 320, level: 0.11 },
    pad: { wave: 'sawtooth', voices: [12, 15, 19, 13], cutoff: 650, level: 0.035, swell: 0.06 },
    tune: { wave: 'triangle', octave: 3, level: 0.06, attack: 0.15, decay: 2.4, every: [1.8, 2.6], motif: [1, 0, 1, 0, 4, 3] },
  },
};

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

  /** The music's and the effects' own levels, 0–100 each, under the overall level. */
  private musicLevel = 1;
  private fxLevel = 1;
  setMix(music: number, effects: number): void {
    this.musicLevel = Math.max(0, Math.min(100, music)) / 100;
    this.fxLevel = Math.max(0, Math.min(100, effects)) / 100;
    if (!this.ctx) return;
    this.music.gain.setTargetAtTime(0.32 * this.musicLevel, this.ctx.currentTime, 0.05);
    this.fx.gain.setTargetAtTime(0.6 * this.fxLevel, this.ctx.currentTime, 0.05);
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
    this.music.gain.value = 0.32 * this.musicLevel;
    this.music.connect(this.master);
    this.fx = c.createGain();
    this.fx.gain.value = 0.6 * this.fxLevel;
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
  //
  // Each place has a score: a low drone, a pad, and a sparse tune made up as it plays, in the place's own scale
  // and voice. Scores crossfade as the company moves between the gate and its battles. Over a battle's score,
  // tension layers come in when someone is near death or a Spasm is due.

  private score: ScoreName | null = null;
  private scoreNodes: { out: GainNode; stop: () => void } | null = null;
  private tension = 0;
  private tensionGain!: GainNode;
  private nextNote = 0;
  private nextPulse = 0;
  private motifStep = 0;

  private startDrone(): void {
    if (this.droneOn) return;
    this.droneOn = true;
    const c = this.ctx!;
    this.tensionGain = c.createGain();
    this.tensionGain.gain.value = 0;
    this.tensionGain.connect(this.music);
    this.heartbeat(38);
    this.setScore(this.score ?? 'gate', true);
    window.setInterval(() => this.schedule(), 150);
  }

  /** Play a place's score, crossfading from the one before. Safe to call before sound is unlocked. */
  setScore(name: ScoreName, force = false): void {
    if (this.score === name && !force) return;
    this.score = name;
    if (!this.ctx) return;
    const c = this.ctx;
    const old = this.scoreNodes;
    if (old) {
      old.out.gain.setTargetAtTime(0, c.currentTime, 0.8);
      window.setTimeout(() => old.stop(), 4000);
    }
    const sc = SCORES[name];
    const out = c.createGain();
    out.gain.value = 0;
    out.gain.setTargetAtTime(1, c.currentTime, 1.2);
    out.connect(this.music);
    const oscs: OscillatorNode[] = [];
    const osc = (type: OscillatorType, f: number, detune = 0) => {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.detune.value = detune;
      o.start();
      oscs.push(o);
      return o;
    };
    // The drone, under a slowly breathing low-pass.
    const df = c.createBiquadFilter();
    df.type = 'lowpass';
    df.frequency.value = sc.drone.cutoff;
    df.Q.value = 2;
    const lfo = osc('sine', 0.05);
    const lfoG = c.createGain();
    lfoG.gain.value = sc.drone.cutoff * 0.4;
    lfo.connect(lfoG).connect(df.frequency);
    for (const [i, st] of sc.drone.voices.entries()) {
      const g = c.createGain();
      g.gain.value = sc.drone.level / (1 + i * 0.6);
      osc(sc.drone.wave, sc.root * 2 ** (st / 12), (i % 2 ? 1 : -1) * 6).connect(g).connect(df);
    }
    df.connect(out);
    // The pad, swelling in and out.
    const pad = c.createGain();
    pad.gain.value = 0;
    const swell = osc('sine', sc.pad.swell);
    const swellG = c.createGain();
    swellG.gain.value = sc.pad.level;
    swell.connect(swellG).connect(pad.gain);
    for (const st of sc.pad.voices) osc(sc.pad.wave, sc.root * 4 * 2 ** (st / 12), (Math.random() - 0.5) * 14).connect(pad);
    const pf = c.createBiquadFilter();
    pf.type = 'lowpass';
    pf.frequency.value = sc.pad.cutoff;
    pad.connect(pf).connect(out);
    // Wind or air under everything, where the place has it.
    let air: AudioBufferSourceNode | null = null;
    if (sc.air) {
      air = c.createBufferSource();
      air.buffer = this.noise;
      air.loop = true;
      const af = c.createBiquadFilter();
      af.type = 'bandpass';
      af.frequency.value = sc.air.freq;
      af.Q.value = 0.7;
      const ag = c.createGain();
      ag.gain.value = sc.air.level;
      air.connect(af).connect(ag).connect(out);
      air.start();
    }
    this.scoreNodes = {
      out,
      stop: () => {
        for (const o of oscs) o.stop();
        air?.stop();
        out.disconnect();
      },
    };
    this.nextNote = c.currentTime + 1.5;
    this.motifStep = 0;
  }

  /** How dangerous the battle is now: 0 calm, 1 someone is low or a Spasm is due, 2 someone is about to fall. */
  setTension(level: number): void {
    this.tension = Math.max(0, Math.min(2, level));
    if (this.ctx) this.tensionGain.gain.setTargetAtTime(this.tension ? 0.5 + this.tension * 0.25 : 0, this.ctx.currentTime, 0.6);
  }

  /** Schedules the score's tune and the tension pulse a little ahead of time. */
  private schedule(): void {
    if (!this.ctx || !this.score || !this.enabled) return;
    const c = this.ctx;
    const sc = SCORES[this.score];
    const ahead = c.currentTime + 0.4;
    while (this.nextNote < ahead) {
      const t = Math.max(this.nextNote, c.currentTime + 0.02);
      // The tune walks its motif, with now and then a note left out or moved, so it never quite repeats.
      const m = sc.tune.motif;
      let deg = m[this.motifStep % m.length];
      this.motifStep++;
      if (Math.random() < 0.18) deg += Math.random() < 0.5 ? 1 : -1;
      if (Math.random() > 0.15) {
        const st = sc.scale[((deg % sc.scale.length) + sc.scale.length) % sc.scale.length] + 12 * Math.floor(deg / sc.scale.length);
        this.note(t, sc.root * 2 ** (sc.tune.octave + st / 12), sc.tune);
      }
      const [lo, hi] = sc.tune.every;
      this.nextNote = t + lo + Math.random() * (hi - lo);
    }
    // Tension: a low pulse on the root, quicker as it rises, and at the top a high trembling second.
    if (this.tension > 0) {
      while (this.nextPulse < ahead) {
        const t = Math.max(this.nextPulse, c.currentTime + 0.02);
        this.pulse(t, sc.root * 2, this.tension);
        this.nextPulse = t + (this.tension > 1 ? 0.42 : 0.7);
      }
    } else this.nextPulse = c.currentTime;
  }

  private note(t: number, f: number, v: Tune): void {
    const c = this.ctx!;
    const o = c.createOscillator();
    o.type = v.wave;
    o.frequency.setValueAtTime(f, t);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v.level, t + v.attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + v.decay);
    const flt = c.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.value = f * 4;
    o.connect(flt).connect(g).connect(this.scoreNodes?.out ?? this.music);
    o.start(t);
    o.stop(t + v.decay + 0.05);
    // A bell rings on in a quieter fifth above.
    if (v.ring) {
      const o2 = c.createOscillator();
      o2.type = 'sine';
      o2.frequency.setValueAtTime(f * 3, t);
      const g2 = c.createGain();
      g2.gain.setValueAtTime(0.0001, t);
      g2.gain.exponentialRampToValueAtTime(v.level * 0.25, t + 0.01);
      g2.gain.exponentialRampToValueAtTime(0.0001, t + v.decay * 0.6);
      o2.connect(g2).connect(this.scoreNodes?.out ?? this.music);
      o2.start(t);
      o2.stop(t + v.decay);
    }
  }

  private pulse(t: number, f: number, level: number): void {
    const c = this.ctx!;
    const o = c.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(f, t);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.09 + level * 0.04, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g).connect(this.tensionGain);
    o.start(t);
    o.stop(t + 0.35);
    if (level > 1) {
      // A minor second high above, trembling.
      const h = c.createOscillator();
      h.type = 'sine';
      h.frequency.setValueAtTime(f * 8 * 2 ** (1 / 12), t);
      const trem = c.createGain();
      trem.gain.setValueAtTime(0.0001, t);
      trem.gain.exponentialRampToValueAtTime(0.03, t + 0.05);
      trem.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      h.connect(trem).connect(this.tensionGain);
      h.start(t);
      h.stop(t + 0.45);
    }
  }

  // ---- The Tally's song ----------------------------------------------------------------------------
  //
  // One melody for the Tally and Ness: a lullaby the founder's mother sang, played on something like a
  // music box. It comes back at the moments that belong to the company (the title, the Ledger signed,
  // each chapter, a battle won or lost, Ness at the window, the end of the act), always the same tune,
  // dressed for the moment. The place's score ducks under it and comes back.

  private themeUntil = 0;

  /**
   * Play the song. 'whole' all of it; 'opening' its first phrase; 'won' the first phrase, resolved up;
   * 'lost' the first phrase, slower and an octave down, left unfinished.
   */
  theme(how: 'whole' | 'opening' | 'won' | 'lost', delay = 0): void {
    if (!this.ctx || !this.enabled) return;
    const c = this.ctx;
    const t0 = c.currentTime + delay + 0.05;
    if (t0 < this.themeUntil) return;
    // D minor, from the D above middle C: [semitones, beats].
    const first: [number, number][] = [[7, 1], [5, 1], [3, 1], [2, 0.5], [3, 0.5], [0, 2]];
    const second: [number, number][] = [[3, 1], [5, 1], [7, 1], [10, 0.5], [8, 0.5], [7, 1], [5, 1], [0, 3]];
    const notes = how === 'whole' ? [...first, ...second] : how === 'won' ? [...first.slice(0, 5), [7, 3] as [number, number]] : how === 'lost' ? first.slice(0, 5) : first;
    const beat = how === 'lost' ? 0.62 : 0.46;
    const root = how === 'lost' ? 146.83 : 293.66;
    let t = t0;
    for (const [st, b] of notes) {
      this.musicBox(t, root * 2 ** (st / 12), Math.max(1.2, b * beat * 2.2));
      t += b * beat;
    }
    // A low fifth under the last note, so the phrase lands.
    if (how !== 'lost') this.musicBox(t - notes[notes.length - 1][1] * beat, root / 2 * 2 ** (notes[notes.length - 1][0] / 12), 3, 0.5);
    this.themeUntil = t;
    // The place's score steps back while it plays.
    const out = this.scoreNodes?.out;
    if (out) {
      out.gain.setTargetAtTime(0.35, t0 - 0.05, 0.3);
      out.gain.setTargetAtTime(1, t + 0.5, 1.2);
    }
  }

  /** One music-box note: a bright pluck with a quieter bell partial, fading long. */
  private musicBox(t: number, f: number, decay: number, level = 1): void {
    const c = this.ctx!;
    for (const [mult, lv] of [[1, 0.09], [3, 0.018], [5.4, 0.006]] as const) {
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(f * mult, t);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(lv * level, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay / mult ** 0.5);
      o.connect(g).connect(this.music);
      o.start(t);
      o.stop(t + decay + 0.05);
    }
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
      case 'tick':
        // The pointer crossing a button: barely there.
        return this.tone('sine', 2200, 1800, 0.025, 0.03);
      case 'page':
        return this.hiss('bandpass', 2500, 1200, 0.18, 0.12);
      case 'quill':
        // A nib on rough paper: a quick dry scratch.
        return this.hiss('bandpass', 4200 + Math.random() * 1800, 2600, 0.05 + Math.random() * 0.04, 0.05);
      case 'scrape':
        // A thumbnail scraping ink off the page.
        this.hiss('highpass', 3000, 1800, 0.28, 0.07);
        return this.hiss('bandpass', 900, 600, 0.3, 0.05, 0.03);
      case 'march':
        // A footfall on flesh: soft and low.
        this.tone('sine', 80 + Math.random() * 12, 50, 0.16, 0.14);
        return this.hiss('lowpass', 380, 120, 0.09, 0.06);
      case 'chapter':
        // The Tithe-house bell, far off, twice.
        this.tone('sine', 196, 195, 2.6, 0.13);
        this.tone('sine', 392, 390, 1.8, 0.05);
        this.tone('sine', 196, 195, 2.6, 0.1, 1.1);
        return this.tone('sine', 294, 293, 2, 0.04, 1.1);
      case 'seal':
        // A thumb pressed into wax, then the bell across the yard.
        this.tone('sine', 90, 45, 0.3, 0.5);
        this.hiss('lowpass', 500, 120, 0.2, 0.25);
        this.tone('sine', 220, 219, 1.8, 0.12, 0.35);
        return this.tone('sine', 466, 463, 1.3, 0.05, 0.35);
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
      // The classes' own voices.
      case 'bone':
        // The Bone-Warden: a heavy knock of bone on bone.
        this.tone('square', 150, 60, 0.12, 0.22);
        return this.hiss('lowpass', 900, 200, 0.12, 0.4);
      case 'leech':
        // The Leechwright: a wet pull, rising.
        this.hiss('bandpass', 300, 1400, 0.3, 0.3);
        return this.tone('sine', 180, 330, 0.3, 0.12);
      case 'chain':
        // The Tithe-Collector: links running out and catching.
        for (let i = 0; i < 5; i++) this.hiss('highpass', 4200, 3000, 0.03, 0.18, i * 0.045);
        return this.tone('triangle', 900, 600, 0.08, 0.08, 0.24);
      case 'gun':
        // The Scaffold-Gunner: a hard crack and its echo off the Wound's walls.
        this.hiss('lowpass', 3000, 300, 0.18, 0.8);
        this.tone('sine', 90, 40, 0.25, 0.4);
        return this.hiss('lowpass', 1200, 200, 0.2, 0.18, 0.22);
      case 'chalk':
        // The Chalk-Binder: a dry scrape and a hushed breath.
        this.hiss('bandpass', 2200, 1600, 0.25, 0.25);
        return this.hiss('highpass', 6000, 4000, 0.5, 0.08, 0.1);
      case 'lamp':
        // The Lamplighter: glass rings, then the flame catches.
        this.tone('sine', 1760, 1750, 0.6, 0.08);
        return this.hiss('bandpass', 600, 1800, 0.35, 0.25, 0.05);
      case 'beat':
        // The Sleeper's heart, once a round: lub, dub.
        this.tone('sine', 64, 40, 0.28, 0.32);
        return this.tone('sine', 58, 36, 0.24, 0.2, 0.3);
      case 'bell':
        // A cracked iron bell: a clangy strike with an off partial, ringing out.
        this.tone('square', 220, 218, 0.08, 0.1);
        this.tone('sine', 220, 219, 1.6, 0.22);
        this.tone('sine', 466, 463, 1.2, 0.1);
        return this.tone('sine', 587, 583, 0.8, 0.06);
      case 'steal':
        // A quick snatch and the clink of a coin going the wrong way.
        this.hiss('highpass', 3000, 5000, 0.08, 0.25);
        return this.tone('sine', 1568, 1046, 0.25, 0.08, 0.05);
      case 'split':
        // A wet tear.
        this.hiss('lowpass', 1400, 200, 0.35, 0.5);
        return this.tone('sawtooth', 110, 55, 0.3, 0.1);
      case 'lose':
        // The heartbeat, twice, then nothing.
        for (const [t, l] of [[0, 0.6], [0.28, 0.4], [1.4, 0.35], [1.68, 0.2]] as const) this.tone('sine', 80, 38, 0.4, l, t);
        return;
    }
  }
}

export const sound = new Audio();
