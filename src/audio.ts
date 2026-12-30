import type { TowerKind } from './types';

interface ToneOpts {
  type?: OscillatorType;
  vol?: number;
  /** exponential slide target offset added to freq (can be negative) */
  slide?: number;
  delay?: number;
}

interface NoiseOpts {
  vol?: number;
  freq?: number;
  q?: number;
  delay?: number;
  /** optional linear ramp target for the bandpass frequency */
  slideTo?: number;
}

/**
 * Tiny WebAudio synthesizer for all game sound effects.
 * No audio assets needed - everything is generated, keeping the game
 * fully self-contained. The context is created lazily on the first user
 * gesture to satisfy autoplay policies.
 */
class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private lastCoin = 0;
  private lastMeow = 0;
  muted = false;

  /** Call from a user gesture (pointerdown/keydown) to unlock audio. */
  unlock(): void {
    if (!this.ctx) {
      const AC: typeof AudioContext | undefined =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.4;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  private get ready(): boolean {
    return !!this.ctx && !!this.master && !this.muted;
  }

  private tone(freq: number, dur: number, opts: ToneOpts = {}): void {
    if (!this.ready) return;
    const ctx = this.ctx!;
    const t0 = ctx.currentTime + (opts.delay ?? 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = opts.type ?? 'square';
    osc.frequency.setValueAtTime(Math.max(30, freq), t0);
    if (opts.slide) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(30, freq + opts.slide),
        t0 + dur,
      );
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(opts.vol ?? 0.2, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.master!);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  private noise(dur: number, opts: NoiseOpts = {}): void {
    if (!this.ready) return;
    const ctx = this.ctx!;
    const t0 = ctx.currentTime + (opts.delay ?? 0);
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(opts.freq ?? 800, t0);
    if (opts.slideTo) {
      filter.frequency.linearRampToValueAtTime(Math.max(40, opts.slideTo), t0 + dur);
    }
    filter.Q.value = opts.q ?? 1;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(opts.vol ?? 0.2, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master!);
    src.start(t0);
    src.stop(t0 + dur);
  }

  // ---- public API ----------------------------------------------------------

  /** Cat-theme accent: a two-note meow (rising, then falling slide). */
  meow(): void {
    this.tone(480, 0.14, { type: 'sawtooth', vol: 0.09, slide: 340 });
    this.tone(760, 0.2, { type: 'sawtooth', vol: 0.08, slide: -420, delay: 0.12 });
  }

  /** Cat-theme event sound: a kitten meow when an enemy goes down. Pitch and
   *  length vary per call (and with the victim's size) so a litter of deaths
   *  never sounds copied; lightly throttled so stacked waves stay listenable. */
  kittenMeow(big = false): void {
    const now = performance.now();
    if (now - this.lastMeow < 90) return;
    this.lastMeow = now;
    const jitter = 0.85 + Math.random() * 0.35;
    const base = (big ? 420 : 640) * jitter;
    const dur = big ? 0.26 : 0.16;
    this.tone(base, dur, { type: 'sawtooth', vol: 0.08, slide: base * 0.55 });
    this.tone(base * 1.25, dur * 1.3, {
      type: 'sawtooth',
      vol: 0.07,
      slide: -base * 0.6,
      delay: dur * 0.8,
    });
  }

  /** Cat-theme event sound: a contented purr for tower upgrades and fusions.
   *  A low carrier amplitude-modulated at ~23 Hz reads as a purr rumble. */
  purr(dur = 1.1): void {
    if (!this.ready) return;
    const ctx = this.ctx!;
    const t0 = ctx.currentTime;
    // envelope: quick rise, hold, fade out
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(0.5, t0 + 0.09);
    env.gain.setValueAtTime(0.5, t0 + Math.max(0.1, dur - 0.3));
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    // tremolo: a ~23 Hz LFO gates the carrier into purr pulses
    const trem = ctx.createGain();
    trem.gain.value = 0.55;
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 23;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.45;
    lfo.connect(lfoGain);
    lfoGain.connect(trem.gain);
    // carrier: low sine plus a soft octave harmonic
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 56;
    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 112;
    const mix = ctx.createGain();
    mix.gain.value = 0.32;
    osc.connect(mix);
    const mix2 = ctx.createGain();
    mix2.gain.value = 0.1;
    osc2.connect(mix2);
    mix.connect(trem);
    mix2.connect(trem);
    trem.connect(env);
    env.connect(this.master!);
    osc.start(t0);
    osc2.start(t0);
    lfo.start(t0);
    osc.stop(t0 + dur + 0.05);
    osc2.stop(t0 + dur + 0.05);
    lfo.stop(t0 + dur + 0.05);
  }

  /** Cat-theme event sound: a grumpy hiss when the boss arrives — a falling
   *  noise sssssh over a low growl. */
  hiss(): void {
    this.noise(0.55, { vol: 0.24, freq: 3200, slideTo: 900, q: 1.1 });
    this.noise(0.35, { vol: 0.14, freq: 1500, slideTo: 700, q: 1.2, delay: 0.14 });
    this.tone(115, 0.45, { type: 'sawtooth', vol: 0.13, slide: -50, delay: 0.05 });
  }

  click(): void {
    this.tone(660, 0.05, { type: 'triangle', vol: 0.12 });
  }

  place(): void {
    this.tone(220, 0.12, { type: 'sine', vol: 0.3, slide: -90 });
    this.noise(0.08, { vol: 0.15, freq: 420 });
  }

  sell(): void {
    this.tone(520, 0.09, { type: 'triangle', vol: 0.2 });
    this.tone(390, 0.12, { type: 'triangle', vol: 0.2, delay: 0.08 });
  }

  upgrade(): void {
    [440, 554, 659, 880].forEach((f, i) =>
      this.tone(f, 0.1, { type: 'triangle', vol: 0.18, delay: i * 0.06 }),
    );
  }

  deny(): void {
    this.tone(140, 0.12, { type: 'sawtooth', vol: 0.15, slide: -40 });
  }

  shoot(type: TowerKind): void {
    switch (type) {
      case 'arrow':
      case 'storm':
        this.tone(880, 0.05, { type: 'square', vol: 0.07, slide: -320 });
        if (type === 'storm') this.tone(1320, 0.04, { type: 'square', vol: 0.04, slide: -500 });
        break;
      case 'cannon':
      case 'demolisher':
        this.noise(0.14, { vol: 0.28, freq: 200, q: 0.8 });
        this.tone(95, 0.12, { type: 'sine', vol: 0.3, slide: -35 });
        break;
      case 'frost':
      case 'glacial':
        this.tone(1250, 0.09, { type: 'sine', vol: 0.1, slide: -500 });
        break;
      case 'sniper':
      case 'railgun':
        this.tone(170, 0.16, { type: 'sawtooth', vol: 0.22, slide: -110 });
        this.noise(0.06, { vol: 0.14, freq: 3000 });
        if (type === 'railgun') this.tone(2400, 0.1, { type: 'sine', vol: 0.05, slide: -1600 });
        break;
    }
  }

  /** Tower fusion: rising arpeggio with a shimmer. */
  fuse(): void {
    [392, 523, 659, 784, 1047].forEach((f, i) =>
      this.tone(f, 0.14, { type: 'triangle', vol: 0.2, delay: i * 0.07 }),
    );
    this.noise(0.3, { vol: 0.08, freq: 5200, q: 2, delay: 0.2 });
  }

  /** Active ability cast: a short rising whoosh. */
  ability(): void {
    this.tone(330, 0.18, { type: 'sawtooth', vol: 0.14, slide: 440 });
    this.noise(0.16, { vol: 0.1, freq: 1600, q: 1.2 });
  }

  /** New personal record fanfare. */
  record(): void {
    [523, 659, 784, 1047, 1319].forEach((f, i) =>
      this.tone(f, 0.2, { type: 'square', vol: 0.14, delay: i * 0.11 }),
    );
  }

  hit(): void {
    this.noise(0.035, { vol: 0.09, freq: 2600 });
  }

  explosion(): void {
    this.noise(0.35, { vol: 0.4, freq: 130, q: 0.6 });
    this.tone(70, 0.3, { type: 'sine', vol: 0.35, slide: -30 });
  }

  death(): void {
    this.tone(300, 0.14, { type: 'square', vol: 0.1, slide: -190 });
  }

  coin(): void {
    const now = performance.now();
    if (now - this.lastCoin < 120) return;
    this.lastCoin = now;
    this.tone(988, 0.06, { type: 'square', vol: 0.09 });
    this.tone(1319, 0.09, { type: 'square', vol: 0.09, delay: 0.06 });
  }

  waveStart(): void {
    this.tone(196, 0.22, { type: 'sawtooth', vol: 0.18 });
    this.tone(294, 0.34, { type: 'sawtooth', vol: 0.18, delay: 0.18 });
  }

  leak(): void {
    this.tone(150, 0.4, { type: 'sawtooth', vol: 0.28, slide: -70 });
    this.noise(0.25, { vol: 0.2, freq: 300 });
  }

  win(): void {
    [523, 659, 784, 1047].forEach((f, i) =>
      this.tone(f, 0.22, { type: 'triangle', vol: 0.22, delay: i * 0.15 }),
    );
  }

  lose(): void {
    [392, 330, 262, 196].forEach((f, i) =>
      this.tone(f, 0.3, { type: 'sawtooth', vol: 0.18, delay: i * 0.2 }),
    );
  }
}

export const sfx = new Sfx();