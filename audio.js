// audio.js
// Мягкий "пиано" звук: несколько гармоник, фильтр-огибающая, ADSR, лёгкий конволвер.
// Без внешних файлов, полной полифонии.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.active = new Map();
    this._verb = null;
    this._shaper = null;
  }

  async _resumeIfNeeded() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    return this.ctx;
  }

  static noteToMidi(note) {
    const m = /^([A-Ga-g])([#b]?)(\d)$/.exec(String(note));
    if (!m) throw new Error(`Bad note: ${note}`);
    const letter = m[1].toUpperCase();
    const acc = m[2];
    const oct = parseInt(m[3], 10);
    const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[letter];
    let semi = base;
    if (acc === '#') semi += 1;
    if (acc === 'b') semi -= 1;
    return (oct + 1) * 12 + semi;
  }

  static midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  static noteToFreq(note) {
    return AudioEngine.midiToFreq(AudioEngine.noteToMidi(note));
  }

  _makeShaper(ctx) {
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i += 1) {
      const x = (i / (curve.length - 1)) * 2 - 1;
      curve[i] = Math.tanh(1.2 * x);
    }
    shaper.curve = curve;
    return shaper;
  }

  _makeIR(ctx, seconds) {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const ch = 2;
    const ir = ctx.createBuffer(ch, len, rate);
    for (let c = 0; c < ch; c += 1) {
      const data = ir.getChannelData(c);
      for (let i = 0; i < len; i += 1) {
        const decay = Math.pow(1 - i / len, 2.6);
        data[i] = (Math.random() * 2 - 1) * decay * 0.3;
      }
    }
    return ir;
  }

  async _initReverb(ctx) {
    if (this._verb) return;
    this._verb = ctx.createConvolver();
    this._verb.normalize = true;
    this._verb.buffer = this._makeIR(ctx, 0.7);
  }

  async noteOn(note) {
    if (this.active.has(note)) return;
    const ctx = await this._resumeIfNeeded();
    const t = ctx.currentTime;
    const f = AudioEngine.noteToFreq(note);

    const oscFund = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const osc3 = ctx.createOscillator();
    oscFund.type = 'sine';
    osc2.type = 'triangle';
    osc3.type = 'sine';
    oscFund.frequency.value = f;
    osc2.frequency.value = f * 2;
    osc3.frequency.value = f * 3;

    const gFund = ctx.createGain(); gFund.gain.value = 0.22;
    const g2 = ctx.createGain();    g2.gain.value = 0.06;
    const g3 = ctx.createGain();    g3.gain.value = 0.03;

    const vcf = ctx.createBiquadFilter();
    vcf.type = 'lowpass';
    vcf.frequency.setValueAtTime(3800, t);
    vcf.Q.value = 0.9;

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(0.28, t + 0.008);
    amp.gain.exponentialRampToValueAtTime(0.14, t + 0.10);
    amp.gain.exponentialRampToValueAtTime(0.03, t + 0.70);

    if (!this._shaper) this._shaper = this._makeShaper(ctx);
    await this._initReverb(ctx);

    oscFund.connect(gFund).connect(vcf);
    osc2.connect(g2).connect(vcf);
    osc3.connect(g3).connect(vcf);

    vcf.connect(this._shaper).connect(amp);
    amp.connect(this._verb);
    amp.connect(ctx.destination);
    this._verb.connect(ctx.destination);

    vcf.frequency.setTargetAtTime(4200, t, 0.01);
    vcf.frequency.setTargetAtTime(1400, t + 0.05, 0.18);

    oscFund.start(t);
    osc2.start(t);
    osc3.start(t);

    this.active.set(note, { oscFund, osc2, osc3, amp });
  }

  noteOff(note) {
    const h = this.active.get(note);
    if (!h || !this.ctx) return;
    const t = this.ctx.currentTime;
    h.amp.gain.setTargetAtTime(0.0001, t, 0.10);
    const stopAt = t + 0.45;
    try { h.oscFund.stop(stopAt); h.osc2.stop(stopAt); h.osc3.stop(stopAt); } catch (e) { /* noop */ }
    this.active.delete(note);
  }
}
