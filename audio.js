export class AudioEngine {
  constructor() {
    this.ctx = null;                 // создадим по жесту
    this.active = new Map();
    // привязываем «разблокировку» на первый жест
    const unlock = this._unlockOnFirstGesture.bind(this);
    addEventListener('pointerdown', unlock, { once: true });
    addEventListener('keydown',      unlock, { once: true });
    addEventListener('touchend',     unlock, { once: true });
  }

  _ensureCtx() {
    if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    return this.ctx;
  }
  async _unlockOnFirstGesture() {
    const ctx = this._ensureCtx();
    try { await ctx.resume(); } catch (_) {}
  }
  async _resumeIfNeeded() {
    const ctx = this._ensureCtx();
    if (ctx.state !== 'running') { try { await ctx.resume(); } catch (_) {} }
    return ctx;
  }

  static noteToFreq(note) {
    const SEMI = { C:0,'C#':1,D:2,'D#':3,E:4,F:5,'F#':6,G:7,'G#':8,A:9,'A#':10,B:11 };
    const m = note.match(/^([A-G])(#?)(\d)$/);
    const name = m[1] + m[2];
    const oct  = +m[3];
    const midi = (oct + 1) * 12 + SEMI[name];
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  async noteOn(note) {
    if (this.active.has(note)) return;
    const ctx = await this._resumeIfNeeded();
    const t = ctx.currentTime;
    const f = AudioEngine.noteToFreq(note);

    // мягкий «пиано-лайт»: две пилы с микродетюном -> фильтр -> ADSR
    const osc1 = ctx.createOscillator(), osc2 = ctx.createOscillator();
    osc1.type = 'sawtooth'; osc2.type = 'sawtooth';
    osc1.frequency.value = f * Math.pow(2, -3/1200);
    osc2.frequency.value = f * Math.pow(2, +3/1200);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.setValueAtTime(2400, t); filter.Q.value = 0.8;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.22, t + 0.01); // attack
    gain.gain.exponentialRampToValueAtTime(0.12, t + 0.10); // decay
    gain.gain.exponentialRampToValueAtTime(0.04, t + 0.60); // sustain fall

    osc1.connect(filter); osc2.connect(filter);
    filter.connect(gain).connect(ctx.destination);
    osc1.start(t); osc2.start(t);

    this.active.set(note, { osc1, osc2, filter, gain });
  }

  noteOff(note) {
    const h = this.active.get(note);
    if (!h || !this.ctx) return;
    const t = this.ctx.currentTime;
    h.gain.gain.setTargetAtTime(0.0001, t, 0.12); // release
    h.osc1.stop(t + 0.5);
    h.osc2.stop(t + 0.5);
    this.active.delete(note);
  }
}

// опционально: зовём явную разблокировку (безопасно)
export function unlockAudioContext(engine) {
  engine?._unlockOnFirstGesture();
}
