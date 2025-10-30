export class Player {
  constructor(
    audio,
    {
      onProgress = () => {},
      onNoteOn = () => {},
      onNoteOff = () => {},
      onUpcoming = () => {},          
      upcomingWindowMs = 2000         
    } = {}
  ) {
    this.audio = audio;
    this.onProgress = onProgress;
    this.onNoteOn = onNoteOn;
    this.onNoteOff = onNoteOff;
    this.onUpcoming = onUpcoming;             
    this.upcomingWindowMs = upcomingWindowMs; 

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

    // Полифония на «момент» (после коллапса дублей)
    this.SOFT_POLY = 24;     // при >= — включаем dense в аудио
    this.HARD_POLY = 18;     // максимум реальных нот, которые запускаем за раз

    // Диапазон твоей клавиатуры C3..E5
    this.MIN_MIDI = 48; // C3
    this.MAX_MIDI = 76; // E5
  }

  static _midiToNote(m) {
    const L = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
    const n = Math.round(m);
    const letter = L[((n % 12) + 12) % 12];
    const oct = Math.floor(n / 12) - 1;
    return `${letter}${oct}`;
  }
  static _noteToMidiSafe(audio, note) {
    try { return audio.constructor.noteToMidi(note); } catch { return null; }
  }

  _normalizeToPiano(note) {
    let m = Player._noteToMidiSafe(this.audio, note);
    if (m == null) return null;
    while (m < this.MIN_MIDI) m += 12;
    while (m > this.MAX_MIDI) m -= 12;
    return Player._midiToNote(m);
  }

  // Равномерный выбор по спектру 
  _pickSpread(keys, maxCount) {
    if (keys.length <= maxCount) return keys;

    // пары [midi, key], отсортированные по высоте
    const pairs = keys.map(k => {
      const m = Player._noteToMidiSafe(this.audio, k);
      return m == null ? null : [m, k];
    }).filter(Boolean).sort((a,b) => a[0] - b[0]);

    const mids = pairs.map(p => p[0]);
    const picked = new Set();
    for (let i = 0; i < maxCount; i += 1) {
      const idx = Math.round((i * (mids.length - 1)) / (maxCount - 1));
      picked.add(Player._midiToNote(mids[idx]));
    }
    return [...picked];
  }

  load(json) {
    this.stop();
    if (!json) { this.song = null; this._groups = []; return; }

    const maxEnd = (json.notes && json.notes.length)
      ? Math.max(...json.notes.map(n => (n.startTime || 0) + (n.duration || 0)))
      : 0;
    const fixedDuration = Math.max(Number(json.duration || 0), maxEnd);
    this.song = { ...json, duration: fixedDuration };

    // сортируем и группируем во «временные кластеры»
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
    // при загрузке можно сразу сообщить, что «предстоящих» пока нет
    if (this.onUpcoming) this.onUpcoming([], this.upcomingWindowMs);
  }

  setSpeed(v) {
    const newSpeed = Math.max(0.1, Number(v) || 1);
    if (newSpeed === this.speed) return;
    
    const wasPlaying = this._isPlaying && !this._isPaused;

    let pos = 0;
    if (this._isPlaying) {
      const elapsed = (performance.now() - this._anchorTS) * this.speed; 
      pos = Math.min(this._startPos + elapsed, this.song?.duration || 0);
    } else if (this._isPaused) {
      pos = this._pausePos;
    }

    this.speed = newSpeed;

    if (wasPlaying) {
      this._scheduleFrom(pos);
    }
  }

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
    this._isPaused = true; this._isPlaying = false;
  }
  stop() {
    // отменить все будущие таймеры и RAF
    this._cancelAll();

    // погасить любые сейчас звучащие ноты + очистить _onAir
    this._silenceAll();

    // на всякий: отключить «плотный» режим и остановить аудио-движок
    this.audio?.setDense?.(false);
    this.audio?.stopAll?.();

    // полный сброс состояния «в ноль»
    this._isPlaying = false;
    this._isPaused  = false;
    this._startPos  = 0;
    this._pausePos  = 0;
    this._anchorTS  = 0;

    // прогресс = 0 и очистка окна «предстоящих» нот
    this.onProgress(0);
    if (this.onUpcoming) this.onUpcoming([], this.upcomingWindowMs);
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

  _clearTimers() {
    for (const id of this._timers) clearTimeout(id);
    this._timers = [];
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = 0;
  }


  _scheduleFrom(startMs) {
    const total = this.song.duration;
    this._cancelAll(); this._silenceAll();

    this._isPlaying = true; this._isPaused = false;
    this._startPos = startMs;
    this._anchorTS = performance.now();

    // прогресс + предстоящие ноты
    const tick = () => {
      const elapsed = (performance.now() - this._anchorTS) * this.speed;
      const pos = Math.min(this._startPos + elapsed, total);

      // прогресс
      this.onProgress(pos / total);

      // предстоящие ноты в окне [0; upcomingWindowMs]
      if (this.song && this.onUpcoming) {
        const win = this.upcomingWindowMs;
        const upcoming = [];
        const notes = this.song.notes || [];
        for (const n of notes) {
          const dt = (n.startTime || 0) - pos; // мс до старта
          if (dt > 0 && dt <= win) {
            const key = this._normalizeToPiano(n.key);
            if (key) upcoming.push({ key, startInMs: dt });
          }
        }
        this.onUpcoming(upcoming, win);
      }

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
      if (this.onUpcoming) this.onUpcoming([], this.upcomingWindowMs);
    }, Math.max(0, (total - startMs)/this.speed + 80)));

    // ноты, начавшиеся до старта — включаем на остаток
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

      // 2) спектральный выбор при переизбытке
      if (keys.length > this.HARD_POLY) {
        keys = this._pickSpread(keys, this.HARD_POLY);
      }

      // 3) сообщаем аудио об очень плотном аккорде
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
          const durMs = Math.max(1, (byKey.get(k)?.duration || 1) / this.speed);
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
