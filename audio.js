// audio.js
'use strict';

export class AudioEngine {
  constructor() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.8;
    this.master.connect(this.ctx.destination);
    this.active = new Map(); // note -> {osc, gain}
  }

  startNote(note, freq, when = 0) {
    if (this.active.has(note)) { return; }
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, this.ctx.currentTime + when);

    osc.frequency.setValueAtTime(freq, this.ctx.currentTime + when);
    osc.connect(gain).connect(this.master);

    // ADSR (очень простая пиано-огибающая)
    const A = 0.005; // attack
    const D = 0.12;  // decay
    const S = 0.22;  // sustain level
    const t0 = this.ctx.currentTime + when;

    gain.gain.linearRampToValueAtTime(1, t0 + A);
    gain.gain.linearRampToValueAtTime(S, t0 + A + D);

    osc.start(t0);
    this.active.set(note, { osc, gain });
  }

  stopNote(note, when = 0) {
    const h = this.active.get(note);
    if (!h) { return; }
    const R = 0.18;
    const t = this.ctx.currentTime + when;
    h.gain.gain.cancelScheduledValues(t);
    h.gain.gain.setTargetAtTime(0, t, R);
    h.osc.stop(t + R * 4);
    this.active.delete(note);
  }

  stopAll() {
    Array.from(this.active.keys()).forEach((n) => this.stopNote(n));
  }

  resumeIfNeeded() {
    if (this.ctx.state === 'suspended') {
      return this.ctx.resume();
    }
    return Promise.resolve();
  }
}
