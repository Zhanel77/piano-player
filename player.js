export class Player {
  constructor(audio, opts = {}) {
    this.audio = audio;
    this.onProgress = opts.onProgress || (() => {});
    this.onNoteOn = opts.onNoteOn || (() => {});
    this.onNoteOff = opts.onNoteOff || (() => {});

    this.song = null;
    this.speed = 1;
    this._state = 'idle'; // idle|playing|paused
    this._startWall = 0;
    this._elapsedWhenPaused = 0;
    this._timers = [];
    this._onAir = new Set(); // звучащие ноты
  }

  load(json) {
    this.stop();
    this.song = json;
  }

  setSpeed(v) {
    this.speed = Math.max(0.25, Math.min(4, Number(v) || 1));
    if (this._state === 'playing') {
      // изменение скорости на лету — перезапланируем оставшееся
      const elapsed = this._elapsed();
      this._scheduleFrom(elapsed);
    }
  }

  play() {
    if (!this.song) return;
    if (this._state === 'playing') return;
    if (this._state === 'paused') {
      this._state = 'playing';
      this._startWall = performance.now() - this._elapsedWhenPaused;
      this._scheduleFrom(this._elapsedWhenPaused);
      return;
    }
    // fresh start
    this._state = 'playing';
    this._startWall = performance.now();
    this._elapsedWhenPaused = 0;
    this._scheduleFrom(0);
  }

  pause() {
    if (this._state !== 'playing') return;
    this._state = 'paused';
    this._elapsedWhenPaused = this._elapsed();
    this._clearTimers();
    // оставить звучащие как есть (естественный релиз)
  }

  stop() {
    this._clearTimers();
    // отпустить всё, что "на воздухе"
    for (const n of this._onAir) {
      this.onNoteOff(n);
      this.audio.noteOff(n);
    }
    this._onAir.clear();
    this._state = 'idle';
    this._elapsedWhenPaused = 0;
    this.onProgress(0);
  }

  _elapsed() {
    if (this._state === 'paused') return this._elapsedWhenPaused;
    if (this._state !== 'playing') return 0;
    const wall = performance.now() - this._startWall;
    return wall * this.speed;
  }

  _scheduleFrom(elapsedMs) {
    this._clearTimers();
    if (!this.song) return;

    const { notes, duration } = this.song;
    const speed = this.speed;

    this.onProgress(Math.min(1, elapsedMs / duration));

    for (const n of notes) {
      const st = (n.startTime - elapsedMs) / speed;
      const et = ((n.startTime + n.duration) - elapsedMs) / speed;

      if (et <= 0) continue; // уже прошло
      // note on
      this._timers.push(setTimeout(() => {
        this.audio.noteOn(n.key);
        this._onAir.add(n.key);
        this.onNoteOn(n.key);
      }, Math.max(0, st)));

      // note off
      this._timers.push(setTimeout(() => {
        this.audio.noteOff(n.key);
        this._onAir.delete(n.key);
        this.onNoteOff(n.key);
      }, Math.max(0, et)));
    }

    // progress updater
    const tick = () => {
      if (this._state !== 'playing') return;
      const e = this._elapsed();
      this.onProgress(Math.min(1, e / duration));
      if (e < duration + 10) {
        this._raf = requestAnimationFrame(tick);
      } else {
        this.stop();
      }
    };
    this._raf = requestAnimationFrame(tick);
  }

  _clearTimers() {
    for (const id of this._timers) clearTimeout(id);
    this._timers = [];
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = 0;
  }
}
