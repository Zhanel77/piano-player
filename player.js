// player.js
'use strict';

import { noteToFreq } from './keys.js';

export class Player {
  constructor(engine, { onStart, onEnd, onProgress, onNoteOn, onNoteOff }) {
    this.engine = engine;
    this.song = null;
    this.speed = 1;
    this.timers = [];
    this.wallStart = 0;
    this.pausedMs = 0;
    this.onStart = onStart;
    this.onEnd = onEnd;
    this.onProgress = onProgress;
    this.onNoteOn = onNoteOn;
    this.onNoteOff = onNoteOff;
    this._raf = 0;
  }

  load(song) {
    this.stop();
    this.song = song;
    this.pausedMs = 0;
  }

  setSpeed(s) { this.speed = s; }

  play() {
    if (!this.song) { return; }
    this.engine.resumeIfNeeded();
    const notes = this.song.notes;
    const base = this.pausedMs;
    this.wallStart = performance.now();

    notes.forEach((n) => {
      const tOn = (n.startTime - base) / this.speed;
      const tOff = (n.startTime + n.duration - base) / this.speed;
      if (tOff <= 0) { return; } // уже проиграли в прошлой части

      const onId = window.setTimeout(() => {
        this.engine.startNote(n.key, noteToFreq(n.key), 0);
        if (this.onNoteOn) { this.onNoteOn(n.key); }
      }, Math.max(0, tOn));

      const offId = window.setTimeout(() => {
        this.engine.stopNote(n.key, 0);
        if (this.onNoteOff) { this.onNoteOff(n.key); }
      }, Math.max(0, tOff));

      this.timers.push(onId, offId);
    });

    // прогресс
    const total = (this.song.duration - base) / this.speed;
    if (this.onStart) { this.onStart(); }
    const tick = () => {
      const elapsed = (performance.now() - this.wallStart);
      const p = total > 0 ? Math.min(1, elapsed / total) : 1;
      if (this.onProgress) { this.onProgress(p); }
      if (p < 1) {
        this._raf = window.requestAnimationFrame(tick);
      } else {
        this.stop(true);
      }
    };
    this._raf = window.requestAnimationFrame(tick);
  }

  pause() {
    if (!this.song) { return; }
    this._clearTimers();
    this.engine.stopAll();
    this.pausedMs += (performance.now() - this.wallStart) * this.speed;
    window.cancelAnimationFrame(this._raf);
  }

  stop(fromEnd = false) {
    this._clearTimers();
    this.engine.stopAll();
    this.pausedMs = 0;
    window.cancelAnimationFrame(this._raf);
    if (fromEnd && this.onEnd) { this.onEnd(); }
    if (!fromEnd && this.onProgress) { this.onProgress(0); }
  }

  _clearTimers() {
    this.timers.forEach((id) => window.clearTimeout(id));
    this.timers = [];
  }
}
