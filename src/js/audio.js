export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.active = new Map();

    this._verb = null;
    this._shaper = null;
    this._comp = null;
    this._mix = null;               // мастер-гейн

    this._dense = false;            // режим сверх-плотных мест
    this.DENSE_THRESHOLD = 20;      // автоматический порог dense по числу голосов

    this.MAX_VOICES = 40;           // лимит одновременно звучащих голосов
  }

  _noteCount() { return this.active.size; }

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
  /*превращает название ноты (например "A4" или "C#3") в число MIDI*/ 
  static noteToMidi(note) {
    const m = /^([A-Ga-g])([#b]?)(-?\d+)$/.exec(String(note));
    if (!m) throw new Error(`Bad note: ${note}`);
    const letter = m[1].toUpperCase();
    const acc = m[2];
    const oct = parseInt(m[3], 10);
    const base = { C:0, D:2, E:4, F:5, G:7, A:9, B:11 }[letter];
    let semi = base;
    if (acc === '#') semi += 1;
    if (acc === 'b') semi -= 1;
    const midi = (oct + 1) * 12 + semi;
    return Math.min(127, Math.max(0, midi));
  }
  /*превращает число MIDI в частоту в герцах*/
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

  _initDynamics(ctx) {
    if (this._comp) return;
    this._comp = ctx.createDynamicsCompressor();
    this._comp.threshold.value = -12;
    this._comp.knee.value = 20;
    this._comp.ratio.value = 8;
    this._comp.attack.value = 0.003;
    this._comp.release.value = 0.250;
  }

  _initMaster(ctx) {
    if (this._mix) return;
    this._mix = ctx.createGain();
    this._mix.gain.value = 0.9;
    this._comp.connect(this._mix);
    this._mix.connect(ctx.destination);
  }

  setDense(on) { this._dense = !!on; }

  async noteOn(note) {
    if (this.active.size >= this.MAX_VOICES) {
      const it = this.active.keys().next();
      if (!it.done) this.noteOff(it.value);
    }
    const ctx = await this._resumeIfNeeded();
    if (!this._shaper) this._shaper = this._makeShaper(ctx);
    await this._initReverb(ctx);
    this._initDynamics(ctx);
    this._initMaster(ctx);

    // мягкий лимит голосов
    if (this._noteCount() >= this.MAX_VOICES) {
      const it = this.active.entries().next();
      if (!it.done) {
        const [oldNote, h] = it.value;
        try { h.amp.gain.cancelScheduledValues(ctx.currentTime); } catch (e) {}
        try { h.amp.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05); } catch (e) {}
        this.active.delete(oldNote);
      }
    }

    // частота
    let f;
    try { f = AudioEngine.noteToFreq(note); } catch { return; }
    if (f < 20 || f > 18000) return;

    const t = ctx.currentTime;

    // ретриг существующей ноты
    const existed = this.active.get(note);
    if (existed) {
      const { amp, vcf } = existed;
      amp.gain.cancelScheduledValues(t);
      amp.gain.setValueAtTime(0.0001, t);
      amp.gain.exponentialRampToValueAtTime(0.28, t + 0.008);
      amp.gain.exponentialRampToValueAtTime(0.14, t + 0.10);
      amp.gain.exponentialRampToValueAtTime(0.03, t + 0.70);
      if (vcf) {
        vcf.frequency.setTargetAtTime(4200, t, 0.01);
        vcf.frequency.setTargetAtTime(1400, t + 0.05, 0.18);
      }
      return;
    }

    // адаптивный мастер-гейн и dense-режим
    const voices = Math.max(1, this._noteCount() + 1);
    const dense = this._dense || voices >= this.DENSE_THRESHOLD;
    const targetGain = Math.min(0.95, 0.9 / Math.sqrt(voices));
    this._mix.gain.cancelScheduledValues(t);
    this._mix.gain.setTargetAtTime(targetGain, t, 0.02);

    // генераторы
    let oscFund; let osc2; let osc3;
    let gFund; let g2; let g3;

    oscFund = ctx.createOscillator();
    oscFund.type = 'sine';
    oscFund.frequency.value = f;

    if (!dense) {
      osc2 = ctx.createOscillator(); osc2.type = 'triangle'; osc2.frequency.value = f * 2;
      osc3 = ctx.createOscillator(); osc3.type = 'sine';     osc3.frequency.value = f * 3;

      gFund = ctx.createGain(); gFund.gain.value = 0.22;
      g2    = ctx.createGain(); g2.gain.value    = 0.06;
      g3    = ctx.createGain(); g3.gain.value    = 0.03;
    } else {
      gFund = ctx.createGain(); gFund.gain.value = 0.28;
    }

    const vcf = ctx.createBiquadFilter();
    vcf.type = 'lowpass';
    vcf.frequency.setValueAtTime(dense ? 3000 : 3800, t);
    vcf.Q.value = 0.9;

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(dense ? 0.24 : 0.28, t + 0.008);
    amp.gain.exponentialRampToValueAtTime(dense ? 0.12 : 0.14, t + 0.10);
    amp.gain.exponentialRampToValueAtTime(dense ? 0.04 : 0.03, t + 0.70);

    // соединения
    oscFund.connect(gFund).connect(vcf);
    if (!dense && osc2 && osc3) {
      osc2.connect(g2).connect(vcf);
      osc3.connect(g3).connect(vcf);
    }

    vcf.connect(this._shaper).connect(amp);

    // посылы: реверб убираем в dense
    if (!dense) amp.connect(this._verb);
    amp.connect(this._comp);
    if (!dense) this._verb.connect(this._comp);
    // далее comp -> mix -> destination (однократно в _initMaster)

    // движение фильтра
    vcf.frequency.setTargetAtTime(4200, t, 0.01);
    vcf.frequency.setTargetAtTime(1400, t + 0.05, 0.18);

    oscFund.start(t);
    if (!dense && osc2 && osc3) { osc2.start(t); osc3.start(t); }

    this.active.set(note, { oscFund, osc2, osc3, amp, vcf });
  }

  noteOff(note) {
    const h = this.active.get(note);
    if (!h || !this.ctx) return;
    const t = this.ctx.currentTime;
    h.amp.gain.cancelScheduledValues(t);
    h.amp.gain.setTargetAtTime(0.0001, t, 0.10);
    const stopAt = t + 0.45;
    try {
      h.oscFund.stop(stopAt);
      if (h.osc2) h.osc2.stop(stopAt);
      if (h.osc3) h.osc3.stop(stopAt);
    } catch (e) {}
    setTimeout(() => {
      try {
        h.oscFund.disconnect();
        if (h.osc2) h.osc2.disconnect();
        if (h.osc3) h.osc3.disconnect();
        h.amp.disconnect();
      } catch (e) {}
    }, 600);
    this.active.delete(note);
  }

  stopAll() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;

    for (const [note, h] of this.active) {
      try {
        h.amp?.gain?.cancelScheduledValues?.(t);
        h.amp?.gain?.setTargetAtTime?.(0.0001, t, 0.03);

        const stopAt = t + 0.08; 
        h.oscFund?.stop?.(stopAt);
        h.osc2?.stop?.(stopAt);
        h.osc3?.stop?.(stopAt);
        h.noise?.stop?.(stopAt);
      } catch (_) {}
    }

    this.active.clear?.();

    try { this.setDense?.(false); } catch(_) {}
  }


  allNotesOff() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const [, h] of this.active) {
      try {
        h.amp.gain.setTargetAtTime(0.0001, t, 0.05);
        h.oscFund.stop(t + 0.10);
        if (h.osc2) h.osc2.stop(t + 0.10);
        if (h.osc3) h.osc3.stop(t + 0.10);
      } catch (e) {}
    }
    this.active.clear();
  }

    // В конец класса AudioEngine
  killAll() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const [note, h] of this.active) {
      try {
        // быстрый релиз, чтобы не хлопало
        h.amp.gain.setTargetAtTime(0.0001, t, 0.05);
        const stopAt = t + 0.12;
        h.oscFund.stop(stopAt);
        h.osc2.stop(stopAt);
        h.osc3.stop(stopAt);
      } catch (e) { /* noop */ }
    }
    this.active.clear();
  }

}
