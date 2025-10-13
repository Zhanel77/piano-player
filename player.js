// player.js
export class Player {
  constructor(engine, hooks = {}) {
    this.engine = engine;
    this.song = null;
    this.speed = 1;
    this.timers = [];
    this.wallStart = 0;
    this.pausedMs = 0;
    this.onStart = hooks.onStart || null;
    this.onEnd = hooks.onEnd || null;
    this.onProgress = hooks.onProgress || null;
    this.onNoteOn = hooks.onNoteOn || null;
    this.onNoteOff = hooks.onNoteOff || null;
    this._raf = 0;
  }
  load(song) { this.stop(); this.song = song; this.pausedMs = 0; }
  setSpeed(s) { this.speed = s; }

  play() {
    if (!this.song) return;
    const notes = this.song.notes;
    const base = this.pausedMs;
    this.wallStart = performance.now();

    notes.forEach((n) => {
      const tOn  = (n.startTime - base) / this.speed;
      const tOff = (n.startTime + n.duration - base) / this.speed;
      if (tOff <= 0) return;
      const onId = window.setTimeout(() => {
        this.engine.noteOn(n.key);
        this.onNoteOn && this.onNoteOn(n.key);
      }, Math.max(0, tOn));
      const offId = window.setTimeout(() => {
        this.engine.noteOff(n.key);
        this.onNoteOff && this.onNoteOff(n.key);
      }, Math.max(0, tOff));
      this.timers.push(onId, offId);
    });

    this.onStart && this.onStart();
    const total = (this.song.duration - base) / this.speed;
    const tick = () => {
      const elapsed = performance.now() - this.wallStart;
      const p = total > 0 ? Math.min(1, elapsed / total) : 1;
      this.onProgress && this.onProgress(p);
      if (p < 1) this._raf = requestAnimationFrame(tick);
      else this.stop(true);
    };
    this._raf = requestAnimationFrame(tick);
  }

  pause() {
    if (!this.song) return;
    this._clearTimers();
    this.engine.active.forEach((_, note) => this.engine.noteOff(note));
    this.pausedMs += (performance.now() - this.wallStart) * this.speed;
    cancelAnimationFrame(this._raf);
  }

  stop(fromEnd = false) {
    this._clearTimers();
    this.engine.active.forEach((_, note) => this.engine.noteOff(note));
    this.pausedMs = 0;
    cancelAnimationFrame(this._raf);
    if (fromEnd) this.onEnd && this.onEnd(); else this.onProgress && this.onProgress(0);
  }

  _clearTimers() { this.timers.forEach(clearTimeout); this.timers = []; }
}
