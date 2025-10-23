// player.js
// Группировка аккордов + коллапс дублей + спектральный сэмплинг.

export class Player {
  constructor(audio, { onProgress = () => {}, onNoteOn = () => {}, onNoteOff = () => {} } = {}) {
    this.audio = audio;
    this.onProgress = onProgress;
    this.onNoteOn = onNoteOn;
    this.onNoteOff = onNoteOff;

    this.song = null;
    this.speed = 1;

    this._timers = [];
    this._raf = 0;
    this._onAir = new Set();

    this._isPlaying = false;
    this._isPaused  = false;
    this._startPos  = 0;
    this._pausePos  = 0;
    this._anchorTS  = 0;

    // тайм-группировка (аккорды)
    this._groups = [];
    this.GROUP_TOL = 2;      // мс — «почти одновременно»

    // Ограничения полифонии на «момент времени» (после коллапса дублей)
    this.SOFT_POLY = 24;     // soft-лимит (включаем dense-режим в аудио)
    this.HARD_POLY = 18;     // столько максимум реально запускаем за раз

    // Диапазон твоей визуальной клавиатуры
    this.MIN_MIDI = 48; // C3
    this.MAX_MIDI = 76; // E5
  }

  static _noteToMidiSafe(audio, note) {
    try { return audio.constructor.noteToMidi(note); } catch { return null; }
  }
  static _midiToNote(m) {
    const L = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
    const n = Math.round(m);
    const letter = L[((n % 12) + 12) % 12];
    const oct = Math.floor(n / 12) - 1;
    return `${letter}${oct}`;
  }
  _normalizeToPiano(note) {
    let m = Player._noteToMidiSafe(this.audio, note);
    if (m == null) return null;
    while (m < this.MIN_MIDI) m += 12;
    while (m > this.MAX_MIDI) m -= 12;
    return Player._midiToNote(m);
  }

  // равномерный выбор нот по спектру при переизбытке
  _pickSpread(keys, maxCount) {
    if (keys.length <= maxCount) return keys;
    const midi = keys.map(k => Player._noteToMidi(k)).sort((a,b)=>a-b);
    const picked = [];
    for (let i = 0; i < maxCount; i += 1) {
      const idx = Math.round((i * (midi.length - 1)) / (maxCount - 1));
      picked.push(Player._midiToNote(midi[idx]));
    }
    // удалить возможные дубли из-за округления
    return Array.from(new Set(picked));
  }

  load(json) {
    this.stop();
    if (!json) { this.song = null; this._groups = []; return; }

    const maxEnd = (json.notes && json.notes.length)
      ? Math.max(...json.notes.map(n => (n.startTime || 0) + (n.duration || 0)))
      : 0;
    const fixedDuration = Math.max(Number(json.duration || 0), maxEnd);
    this.song = { ...json, duration: fixedDuration };

    // сортируем и группируем
    const notes = Array.isArray(json.notes) ? [...json.notes] : [];
    notes.sort((a,b)=> (a.startTime||0) - (b.startTime||0));
    this._groups = [];
    let cur = null;
    for (const n of notes) {
      const t = Math.round((n.startTime||0)/this.GROUP_TOL)*this.GROUP_TOL;
      if (!cur || Math.abs(t - cur.t) > this.GROUP_TOL) {
        cur = { t, notes: [] };
        this._groups.push(cur);
      }
      cur.notes.push(n);
    }

    this._pausePos = 0;
    this.onProgress(0);
  }

  setSpeed(v) { this.speed = Math.max(0.1, Number(v)||1); }

  play() {
    if (!this.song) return;
    if (this._isPlaying && !this._isPaused) return;
    const from = this._isPaused ? this._pausePos : 0;
    this._scheduleFrom(from);
  }

  pause() {
    if (!this._isPlaying || this._isPaused) return;
    const elapsedMs = (performance.now() - this._anchorTS) * this.speed;
    this._pausePos = Math.min(this._startPos + elapsedMs, this.song.duration);
    this._cancelAll(); this._silenceAll();
    this.audio?.stopAll?.();
    this._isPaused = true;
    this._isPlaying = false;
  }

  stop() {
    this._cancelAll(); this._silenceAll();
    this.audio?.stopAll?.();
    this._isPlaying = false; this._isPaused = false;
    this._pausePos = 0; this._startPos = 0;
    this.onProgress(0);
  }

  _cancelAll() {
    for (const t of this._timers) clearTimeout(t);
    this._timers.length = 0;
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = 0;
  }
  _silenceAll() {
    for (const k of Array.from(this._onAir)) {
      try { this.audio.noteOff(k); } catch {}
      this.onNoteOff(k);
    }
    this._onAir.clear();
  }

  _scheduleFrom(startMs) {
    const total = this.song.duration;
    this._cancelAll(); this._silenceAll();

    this._isPlaying = true; this._isPaused = false;
    this._startPos = startMs;
    this._anchorTS = performance.now();

    // прогресс
    const tick = () => {
      const elapsed = (performance.now() - this._anchorTS) * this.speed;
      const pos = Math.min(this._startPos + elapsed, total);
      this.onProgress(pos / total);
      if (pos >= total) return;
      this._raf = requestAnimationFrame(tick);
    };
    this._raf = requestAnimationFrame(tick);

    // гарантированный финал
    this._timers.push(setTimeout(() => {
      this.audio?.setDense?.(false);
      this._silenceAll();
      this.audio?.stopAll?.();
      this._isPlaying = false;
      this._isPaused = false;
      this._pausePos = 0;
      this.onProgress(1);
    }, Math.max(0, (total - startMs)/this.speed + 80)));

    // ноты, которые уже идут в момент старта
    for (const n of this.song.notes) {
      const key = this._normalizeToPiano(n.key);
      if (!key) continue;
      const nStart = n.startTime, nEnd = n.startTime + n.duration;
      if (nStart < startMs && startMs < nEnd) {
        if (this._onAir.size < this.SOFT_POLY || this._onAir.has(key)) {
          try { this.audio.noteOn(key); } catch {}
          this._onAir.add(key); this.onNoteOn(key);
        }
        const left = (nEnd - startMs)/this.speed;
        this._timers.push(setTimeout(() => {
          try { this.audio.noteOff(key); } catch {}
          this._onAir.delete(key); this.onNoteOff(key);
        }, Math.max(0,left)));
      }
    }

    // будущие группы
    for (const g of this._groups) {
      if (g.t < startMs) continue;

      // 1) нормализуем и коллапсируем дубликаты (берём max duration)
      const byKey = new Map();
      for (const n of g.notes) {
        const k = this._normalizeToPiano(n.key);
        if (!k) continue;
        const cur = byKey.get(k);
        const dur = n.duration || 0;
        if (!cur || dur > cur.duration) byKey.set(k, { key:k, duration: dur });
      }
      let keys = Array.from(byKey.keys());

      // 2) спектральный сэмплинг при переизбытке
      if (keys.length > this.HARD_POLY) {
        keys = this._pickSpread(keys, this.HARD_POLY);
      }

      // 3) включаем dense-режим в аудио, если аккорд большой
      this.audio?.setDense?.(keys.length >= this.SOFT_POLY);

      const delay = Math.max(0, (g.t - startMs)/this.speed);

      // Запуск группы
      const onTimer = setTimeout(() => {
        for (const k of keys) {
          if (this._onAir.size >= this.HARD_POLY && !this._onAir.has(k)) continue;
          try { this.audio.noteOn(k); } catch {}
          this._onAir.add(k);
          this.onNoteOn(k);

          // off по максимальной длительности из byKey
          const durMs = Math.max(1, byKey.get(k).duration / this.speed);
          const off = setTimeout(() => {
            try { this.audio.noteOff(k); } catch {}
            this._onAir.delete(k);
            this.onNoteOff(k);
          }, durMs);
          this._timers.push(off);
        }
      }, delay);

      this._timers.push(onTimer);
    }
  }
}
