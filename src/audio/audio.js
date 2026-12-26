// All music and sound is made here from oscillators and noise, so there are no files to load.
const midi = n => 440 * 2 ** ((n - 69) / 12);
const BPM = 132, STEP = 60 / BPM / 4;

// Each bar: chord root, chord type, and the tune as [sixteenth, note, length].
const C = [48, 4], G = [43, 4], Am = [45, 3], F = [41, 4];
const TUNE = [
  [C, [[0, 72, 2], [2, 76, 2], [4, 79, 4], [10, 76, 2], [12, 79, 4]]],
  [G, [[0, 74, 2], [2, 79, 2], [4, 83, 4], [10, 79, 2], [12, 74, 4]]],
  [Am, [[0, 72, 2], [2, 76, 2], [4, 81, 4], [10, 79, 2], [12, 76, 4]]],
  [F, [[0, 77, 3], [3, 76, 3], [6, 74, 2], [8, 72, 6]]],
  [C, [[0, 76, 2], [2, 76, 2], [6, 76, 2], [8, 79, 4], [12, 84, 4]]],
  [G, [[0, 83, 2], [2, 81, 2], [4, 79, 4], [8, 74, 4], [12, 79, 4]]],
  [F, [[0, 81, 4], [4, 79, 2], [6, 77, 2], [8, 76, 4], [12, 74, 4]]],
  [G, [[0, 74, 2], [2, 76, 2], [4, 79, 6], [12, 79, 2], [14, 79, 2]]],
  [Am, [[0, 81, 6], [6, 84, 2], [8, 83, 4], [12, 81, 4]]],
  [F, [[0, 77, 6], [6, 81, 2], [8, 79, 8]]],
  [C, [[0, 76, 2], [2, 79, 2], [4, 84, 6], [12, 79, 4]]],
  [G, [[0, 74, 4], [4, 71, 4], [8, 74, 8]]],
  [Am, [[0, 81, 2], [2, 81, 2], [4, 84, 4], [8, 83, 2], [10, 81, 2], [12, 76, 4]]],
  [F, [[0, 77, 2], [2, 81, 2], [4, 84, 4], [8, 81, 8]]],
  [G, [[0, 79, 2], [2, 83, 2], [4, 86, 4], [8, 83, 2], [10, 79, 2], [12, 74, 4]]],
  [G, [[0, 79, 4], [4, 81, 4], [8, 83, 4], [12, 86, 4]]],
];

export class Audio {
  constructor() {
    this.music = true;
    this.sound = true;
    try { Object.assign(this, JSON.parse(localStorage.getItem('smash-audio') || '{}')); } catch { /* private window */ }
    this.ctx = null;
    this.last = {};
    this.played = {};
  }

  /** Browsers only allow sound after a click, so this is called from the Play button. */
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const ctx = this.ctx = new AudioContext();
    this.out = ctx.createDynamicsCompressor();
    this.out.threshold.value = -14; this.out.ratio.value = 8;
    this.meter = ctx.createAnalyser();
    this.meter.fftSize = 2048;
    const master = ctx.createGain();
    master.gain.value = .85;
    this.out.connect(master).connect(this.meter).connect(ctx.destination);
    this.musicBus = ctx.createGain();
    this.soundBus = ctx.createGain();
    this.musicBus.connect(this.out); this.soundBus.connect(this.out);
    this.noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.#apply();

    this.engine = { osc: ctx.createOscillator(), sub: ctx.createOscillator(), filter: ctx.createBiquadFilter(), gain: ctx.createGain() };
    const e = this.engine;
    e.osc.type = 'sawtooth'; e.sub.type = 'square';
    e.filter.type = 'lowpass'; e.gain.gain.value = 0;
    e.osc.connect(e.filter); e.sub.connect(e.filter); e.filter.connect(e.gain).connect(this.soundBus);
    e.osc.start(); e.sub.start();
    // The chop of the helicopter's blades: the engine's loudness wobbles.
    e.chop = ctx.createOscillator(); e.depth = ctx.createGain();
    e.chop.type = 'square'; e.chop.frequency.value = 11; e.depth.gain.value = 0;
    e.chop.connect(e.depth).connect(e.gain.gain);
    e.chop.start();
    // Rushing water, silent until the hose is on.
    const water = ctx.createBufferSource(), band = ctx.createBiquadFilter();
    water.buffer = this.noiseBuffer; water.loop = true;
    band.type = 'bandpass'; band.frequency.value = 2200; band.Q.value = .6;
    this.hose = ctx.createGain(); this.hose.gain.value = 0;
    water.connect(band).connect(this.hose).connect(this.soundBus);
    water.start();

    this.step = 0;
    this.next = ctx.currentTime + .1;
    this.timer = setInterval(() => this.#schedule(), 40);
  }

  pause(on) { if (this.ctx) on ? this.ctx.suspend() : this.ctx.resume(); }

  toggle(which) {
    this[which] = !this[which];
    try { localStorage.setItem('smash-audio', JSON.stringify({ music: this.music, sound: this.sound })); } catch { /* private window */ }
    this.#apply();
    return this[which];
  }

  #apply() {
    if (!this.ctx) return;
    this.musicBus.gain.value = this.music ? .33 : 0;
    this.soundBus.gain.value = this.sound ? .9 : 0;
  }

  /** Loudness right now, for the tests. */
  level() {
    if (!this.ctx) return 0;
    const a = new Float32Array(this.meter.fftSize);
    this.meter.getFloatTimeDomainData(a);
    return Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);
  }

  // ------------------------------------------------------------- building blocks

  #env(gain, t, vol, attack, length, bus) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(.0002, vol), t + attack);
    g.gain.exponentialRampToValueAtTime(.0001, t + length);
    gain.connect(g).connect(bus);
  }

  #tone(type, from, to, length, vol, { at = 0, bus = this.soundBus, attack = .005 } = {}) {
    const t = this.ctx.currentTime + at, o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    if (to !== from) o.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + length);
    this.#env(o, t, vol, attack, length, bus);
    o.start(t); o.stop(t + length + .05);
  }

  #noise(length, vol, from, to, { at = 0, type = 'lowpass', bus = this.soundBus, attack = .005, q = 1 } = {}) {
    const t = this.ctx.currentTime + at, src = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + length);
    src.connect(f);
    this.#env(f, t, vol, attack, length, bus);
    src.start(t, Math.random()); src.stop(t + length + .05);
  }

  #schedule() {
    const ctx = this.ctx;
    if (this.next < ctx.currentTime - .3) this.next = ctx.currentTime;
    while (this.next < ctx.currentTime + .2) {
      const at = Math.max(0, this.next - ctx.currentTime), bus = this.musicBus;
      const bar = Math.floor(this.step / 16) % TUNE.length, s = this.step % 16;
      const [[root, third], notes] = TUNE[bar];
      if (s % 8 === 0) this.#tone('sine', 150, 45, .16, .9, { at, bus });
      if (s % 8 === 4) this.#noise(.14, .45, 3000, 900, { at, bus, type: 'bandpass' });
      if (s % 2 === 0) this.#noise(.04, s % 4 ? .16 : .09, 9000, 7000, { at, bus, type: 'highpass' });
      if (s % 2 === 0) this.#tone('triangle', midi(root + (s % 4 ? 12 : 0)), midi(root + (s % 4 ? 12 : 0)), STEP * 1.7, .55, { at, bus });
      if (s % 2 === 1) this.#tone('square', midi(root + 24 + [0, third, 7, 12][(s >> 1) % 4]), midi(root + 24 + [0, third, 7, 12][(s >> 1) % 4]), STEP * .8, .07, { at, bus });
      for (const [start, note, len] of notes) if (start === s) this.#tone('square', midi(note), midi(note), STEP * len * .95, .16, { at, bus, attack: .012 });
      this.next += STEP;
      this.step++;
    }
  }

  // ------------------------------------------------------------- sound effects

  /** @param vol 0..1, falls off with distance from the player */
  play(name, vol = 1) {
    if (!this.ctx || this.ctx.state !== 'running' || !this.sound || vol < .03) return;
    const now = this.ctx.currentTime;
    const gap = { boom: .07, crunch: .09, rubble: .1, carhit: .08, tree: .08, splash: .12, honk: .5, roar: 1.2, step: .15, stomp: .3, toot: 1, derail: .8, wheel: 1, elephant: .7, giraffe: .5, lion: .9, penguin: .3, monkey: .3, boat: .6, siren: 1.8, firework: .25, meteor: .12 }[name] ?? .03;
    if (now - (this.last[name] ?? -9) < gap) return;
    this.last[name] = now;
    this.played[name] = (this.played[name] ?? 0) + 1;
    const r = .85 + Math.random() * .3;
    switch (name) {
      case 'rocket': this.#noise(.45, .5 * vol, 2600 * r, 300, { type: 'bandpass' }); this.#tone('sawtooth', 320 * r, 90, .25, .18 * vol); break;
      case 'cluster': this.#noise(.3, .5 * vol, 1800, 400, { type: 'bandpass' }); this.#tone('square', 180, 520, .2, .2 * vol); break;
      case 'mega': this.#tone('sawtooth', 110, 40, .8, .5 * vol); this.#noise(.8, .4 * vol, 900, 120); break;
      case 'laser': this.#tone('sawtooth', 1500, 220, 1.5, .22 * vol); this.#tone('square', 1520, 232, 1.5, .14 * vol); this.#noise(1.5, .2 * vol, 6000, 2000, { type: 'highpass' }); break;
      case 'meteorcall': [0, .1, .2, .3].forEach((at, i) => this.#tone('square', 400 + i * 150, 400 + i * 150, .12, .2 * vol, { at })); break;
      case 'meteor': this.#tone('sine', 1500 * r, 250, .9, .16 * vol); break;
      case 'hole': this.#tone('sine', 60, 420, .7, .4 * vol); break;
      case 'holeopen': for (let i = 0; i < 4; i++) this.#tone('sawtooth', 50 + i * 3, 200 + i * 40, 3.5, .14 * vol, { at: i * .05, attack: .5 }); this.#noise(3.5, .35 * vol, 100, 1800, { type: 'bandpass', attack: 1, q: 4 }); break;
      case 'boom':
        this.#noise(.9, .85 * vol, 2200 * r, 90);
        this.#tone('sine', 130 * r, 28, .6, .9 * vol);
        this.#noise(.12, .6 * vol, 7000, 2000, { type: 'highpass' });
        break;
      case 'bigboom':
        this.#noise(2.6, vol, 1600, 45);
        this.#tone('sine', 90, 20, 2, vol);
        this.#tone('square', 60, 25, 1.2, .35 * vol);
        this.#noise(.3, .8 * vol, 8000, 1000, { type: 'highpass' });
        break;
      case 'collapse':
        this.#noise(2.8, .8 * vol, 500, 60, { attack: .15 });
        for (let i = 0; i < 10; i++) this.#noise(.18, .4 * vol, 1400 * Math.random() + 300, 120, { at: i * .17 + Math.random() * .1 });
        break;
      case 'rubble': this.#noise(.25, .4 * vol, 900 * r, 150); break;
      case 'crunch': this.#noise(.22, .55 * vol, 1900 * r, 300, { type: 'bandpass', q: .7 }); this.#tone('square', 90 * r, 40, .15, .3 * vol); break;
      case 'carhit': this.#tone('square', 260 * r, 70, .25, .25 * vol); this.#tone('triangle', 1900 * r, 1300, .2, .12 * vol); break;
      case 'tree': this.#noise(.3, .35 * vol, 4000, 900, { type: 'highpass' }); break;
      case 'jump': this.#tone('square', 260, 560, .16, .14 * vol); break;
      case 'land': this.#noise(.12, .3 * vol, 500, 90); break;
      case 'splash': this.#noise(.3, .3 * vol, 3500, 700, { type: 'bandpass' }); break;
      case 'switch': this.#tone('square', 520, 520, .06, .18 * vol); this.#tone('square', 780, 780, .08, .18 * vol, { at: .06 }); break;
      case 'pickup': [72, 76, 79, 84, 88].forEach((n, i) => this.#tone('square', midi(n), midi(n), .16, .22 * vol, { at: i * .065 })); break;
      case 'star': [[72, 0], [72, .14], [72, .28], [79, .42], [84, .72]].forEach(([n, at], i) => { this.#tone('square', midi(n), midi(n), i > 2 ? .6 : .14, .3, { at }); this.#tone('triangle', midi(n - 12), midi(n - 12), i > 2 ? .6 : .14, .4, { at }); }); break;
      case 'empty': this.#tone('square', 300, 150, .2, .2 * vol); break;
      case 'enter': [55, 62, 67].forEach((n, i) => this.#tone('sawtooth', midi(n), midi(n + 5), .14, .18 * vol, { at: i * .09 })); break;
      case 'exit': this.#tone('square', 400, 200, .15, .16 * vol); break;
      case 'honk': this.#tone('square', 330, 330, .35, .25 * vol); this.#tone('square', 415, 415, .35, .25 * vol); break;
      case 'step': this.#tone('sine', 90 * r, 30, .25, .6 * vol); this.#noise(.18, .3 * vol, 500, 80); break;
      case 'stomp': this.#tone('sine', 110, 24, .9, vol); this.#noise(1.2, .8 * vol, 1200, 50); this.#noise(.15, .5 * vol, 5000, 1500, { type: 'highpass' }); break;
      case 'roar':
        for (const [f, v] of [[150, .3], [157, .22], [76, .3]]) this.#tone('sawtooth', f, f * .45, 1.4, v * vol, { attack: .12 });
        this.#noise(1.4, .6 * vol, 1500, 250, { type: 'bandpass', q: 1.5, attack: .15 });
        break;
      case 'rebuild': for (let i = 0; i < 30; i++) { const n = 60 + [0, 4, 7][i % 3] + Math.floor(i / 3) * 2; this.#tone('square', midi(n), midi(n), .09, .12 * vol, { at: i * .14 }); this.#noise(.04, .2 * vol, 3000, 1500, { at: i * .14 + .07, type: 'bandpass' }); } break;
      case 'rebuilt': [72, 76, 79, 84].forEach((n, i) => this.#tone('triangle', midi(n), midi(n), .7, .3 * vol, { at: i * .05 })); break;
      case 'toot': for (const at of [0, .35]) for (const f of [392, 494]) this.#tone('square', f, f, at ? .6 : .25, .16 * vol, { at, attack: .03 }); break;
      case 'derail': this.#noise(1.4, .8 * vol, 3000, 150); this.#tone('square', 700 * r, 100, .8, .2 * vol); this.#tone('triangle', 2400, 900, .9, .14 * vol); break;
      case 'wheel': for (let i = 0; i < 8; i++) this.#tone('square', midi(84 - i * 3), midi(82 - i * 3), .14, .18 * vol, { at: i * .11 }); break;
      case 'elephant': this.#tone('sawtooth', 300 * r, 620, .25, .22 * vol, { attack: .05 }); this.#tone('sawtooth', 620 * r, 380, .6, .22 * vol, { at: .22 }); this.#tone('square', 310, 190, .8, .08 * vol); break;
      case 'giraffe': this.#tone('sine', 180 * r, 520, .3, .4 * vol); break;
      case 'lion': this.#tone('sawtooth', 130 * r, 60, .9, .3 * vol, { attack: .1 }); this.#noise(.9, .5 * vol, 900, 200, { type: 'bandpass', attack: .1 }); break;
      case 'penguin': this.#tone('square', 700 * r, 1000, .1, .14 * vol); this.#tone('square', 800 * r, 600, .12, .14 * vol, { at: .11 }); break;
      case 'monkey': for (let i = 0; i < 3; i++) this.#tone('square', 500 * r, 1100, .09, .15 * vol, { at: i * .12 }); break;
      case 'boat': this.#tone('sawtooth', 150, 145, .7, .3 * vol, { attack: .05 }); break;
      case 'bell': for (const at of [0, .18]) { this.#tone('triangle', 2100, 2100, .25, .25 * vol, { at }); this.#tone('sine', 2650, 2650, .2, .12 * vol, { at }); } break;
      case 'siren': for (let i = 0; i < 6; i++) this.#tone('square', i % 2 ? 660 : 880, i % 2 ? 660 : 880, .3, .16 * vol, { at: i * .3, attack: .02 }); break;
      case 'grab': this.#tone('triangle', 180, 900, .18, .35 * vol); this.#noise(.08, .4 * vol, 4000, 1500, { type: 'highpass' }); break;
      case 'drop': this.#tone('triangle', 700, 150, .25, .3 * vol); break;
      case 'miss': this.#tone('square', 220, 180, .12, .14 * vol); break;
      case 'firework': this.#noise(.5, .5 * vol, 3000, 300); for (let i = 0; i < 5; i++) this.#noise(.05, .3 * vol, 7000, 3000, { at: .2 + i * .07 + Math.random() * .05, type: 'highpass' }); break;
      case 'click': this.#tone('square', 660, 880, .07, .2 * vol); break;
    }
  }

  water(on) { if (this.ctx) this.hose.gain.setTargetAtTime(on ? .3 : 0, this.ctx.currentTime, .06); }

  /** The motor of whatever is being driven; pass null when on foot. Higher in the air sounds higher. */
  motor(kind, speed, height = 0) {
    if (!this.ctx) return;
    const e = this.engine, t = this.ctx.currentTime, s = Math.abs(speed);
    const set = (param, v) => param.setTargetAtTime(v, t, .08);
    set(e.depth.gain, kind === 'heli' ? .09 : 0);
    if (!kind) return set(e.gain.gain, 0);
    const [base, rise, cut, vol] = kind === 'monster' ? [46, 3.2, 520, .2] : kind === 'racer' ? [80, 6, 1300, .1] : kind === 'heli' ? [62, 1, 800, .12] : kind === 'fire' ? [54, 3.5, 700, .16] : [120, 3, 2400, .07];
    const hz = base + s * rise + height * 2.5;
    set(e.osc.frequency, hz);
    set(e.sub.frequency, hz / 2);
    set(e.filter.frequency, cut + s * 30);
    set(e.gain.gain, vol);
  }
}
