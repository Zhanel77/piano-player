import { AudioEngine } from './audio.js';
import { Recorder } from './recorder.js';
import { KEYBOARD_TO_NOTE } from './keys.js';
import { Player } from './player.js';

function toSharpName(note) {
  try {
    const m = AudioEngine.noteToMidi(note);  // понимает и b, и #
    const L = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
    const letter = L[((m % 12) + 12) % 12];
    const oct = Math.floor(m / 12) - 1;
    return `${letter}${oct}`;
  } catch {
    return note;
  }
}

/* ===== helpers ===== */
const WHITE_ORDER = ['C','D','E','F','G','A','B'];
const BLACK_AFTER = new Set(['C','D','F','G','A']);

function* noteRange(from,to){
  let n = from[0], o = +from.slice(1);
  const [en, eo] = [to[0], +to.slice(1)];
  while(true){
    yield n + o;
    if(n===en && o===eo) break;
    const i = WHITE_ORDER.indexOf(n);
    if(i===WHITE_ORDER.length-1){ n='C'; o++; } else n = WHITE_ORDER[i+1];
  }
}

/* ===== DOM build ===== */
const piano = document.getElementById('piano');
const whites = [];

for (const note of noteRange('C3','E5')) {
  const w = document.createElement('div');
  w.className='white'; w.dataset.note=note;
  w.innerHTML=`<span class="wlabel">${note[0]}</span>`;
  piano.appendChild(w); whites.push(w);

  if (BLACK_AFTER.has(note[0])) {
    const b = document.createElement('div');
    b.className='black';
    b.dataset.after=note;
    b.dataset.note=`${note[0]}#${note.slice(1)}`;
    b.innerHTML=`<span class="blabel">${note[0]}#</span>`;
    piano.appendChild(b);
  }
}

function layoutBlackKeys(){
  const map = Object.fromEntries(whites.map(w=>[w.dataset.note,w]));
  document.querySelectorAll('.black').forEach(b=>{
    const a = map[b.dataset.after]; if(!a) return;
    b.style.left = `${a.offsetLeft + a.offsetWidth*0.66}px`;
  });
}
layoutBlackKeys();
requestAnimationFrame(layoutBlackKeys);   // Firefox любит второй проход
addEventListener('resize', layoutBlackKeys);

/* ===== upcoming overlay (над клавишами) ===== */
const upcomingOverlay = document.createElement('div');
upcomingOverlay.id = 'upcomingOverlay';
upcomingOverlay.className = 'upcoming-overlay';
piano.appendChild(upcomingOverlay);

/* Кэш X-координат центров клавиш, чтобы не трогать layout в рендере */
const keyCenterX = new Map();
function rebuildKeyCenters() {
  const host = piano.getBoundingClientRect();
  document.querySelectorAll('[data-note]').forEach(el => {
    const r = el.getBoundingClientRect();
    keyCenterX.set(el.dataset.note, (r.left - host.left) + (r.width / 2));
  });
}
rebuildKeyCenters();
addEventListener('resize', () => requestAnimationFrame(rebuildKeyCenters));

function clearUpcoming() {
  while (upcomingOverlay.firstChild) upcomingOverlay.removeChild(upcomingOverlay.firstChild);
}

let upRAF = 0;
let upLast = null;
const MAX_PER_KEY = 6; // максимум точек на одну клавишу за окно

function renderUpcoming(list, windowMs) {
  // throttle через rAF
  upLast = { list, windowMs };
  if (upRAF) return;
  upRAF = requestAnimationFrame(() => {
    upRAF = 0;
    _renderUpcoming(upLast.list, upLast.windowMs);
  });
}

function _renderUpcoming(list, windowMs) {
  clearUpcoming();
  if (!list || !list.length) return;

  const h = upcomingOverlay.clientHeight || piano.clientHeight || 1;

  // группируем по клавише: key -> [dt...]
  const byKey = new Map();
  for (const it of list) {
    const arr = byKey.get(it.key) || [];
    arr.push(it.startInMs);
    byKey.set(it.key, arr);
  }

  const frag = document.createDocumentFragment();

  byKey.forEach((arr, key) => {
    const x = keyCenterX.get(key);
    if (x == null) return;

    // ближние события первыми
    arr.sort((a, b) => a - b);
    const limited = arr.slice(0, MAX_PER_KEY);

    for (const dt of limited) {
      const t = Math.max(0, Math.min(1, dt / windowMs)); // 0..1
      const y = h - Math.round(t * h);

      const dot = document.createElement('div');
      dot.className = 'up-marker';
      // без принудительных left/top — используем transform (дешевле)
      dot.style.transform = `translate(${Math.round(x - 3)}px, ${Math.max(0, y - 3)}px)`;
      dot.title = `${key} in ${(dt / 1000).toFixed(2)}s`;
      frag.appendChild(dot);
    }
  });

  upcomingOverlay.appendChild(frag);
}

/* ===== interaction ===== */
const audio = new AudioEngine();
const recorder = new Recorder();

const statusText = document.getElementById('statusText');

function noteOnVisual(note){
  const el = piano.querySelector(`[data-note="${note}"]`);
  if (el) el.classList.add('active');
  audio.noteOn(note);          // audio.js сам резюмит контекст
  recorder.noteDown(note);
}
function noteOffVisual(note){
  const el = piano.querySelector(`[data-note="${note}"]`);
  if (el) el.classList.remove('active');
  audio.noteOff(note);
  recorder.noteUp(note);
}

// pointer
function bindPointer(el){
  const note = el.dataset.note;
  el.addEventListener('pointerdown', e=>{
    el.setPointerCapture(e.pointerId);
    noteOnVisual(note);
  });
  ['pointerup','pointercancel','pointerleave'].forEach(t=>{
    el.addEventListener(t, ()=>noteOffVisual(note));
  });
}
document.querySelectorAll('[data-note]').forEach(bindPointer);

// keyboard
const down = new Set();
addEventListener('keydown', e=>{
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  const note = KEYBOARD_TO_NOTE[k];
  if (!note) return;
  e.preventDefault();
  if (down.has(k)) return;
  down.add(k);
  noteOnVisual(note);
});
addEventListener('keyup', e=>{
  const k = e.key.toLowerCase();
  const note = KEYBOARD_TO_NOTE[k];
  if (!note) return;
  down.delete(k);
  noteOffVisual(note);
});

/* ===== recording UI ===== */
const btnRecord   = document.getElementById('btnRecord');
const btnStopRec  = document.getElementById('btnStopRec');
const btnDownload = document.getElementById('btnDownload');

function setRecUI(active) {
  btnRecord.disabled   = active;
  btnStopRec.disabled  = !active;
  btnDownload.disabled = active;

  if (statusText) {
    if (active) {
      statusText.textContent = 'Recording…';
      statusText.classList.add('status--recording');
    } else {
      statusText.textContent = '';                 
      statusText.classList.remove('status--recording');
    }
  }
}

btnRecord.addEventListener('click', ()=>{
  recorder.start();
  setRecUI(true);
});
btnStopRec.addEventListener('click', ()=>{
  const json = recorder.stop('My Song');
  setRecUI(false);
  btnDownload.dataset.json = JSON.stringify(json);
});
btnDownload.addEventListener('click', ()=>{
  const data = btnDownload.dataset.json; if(!data) return;
  const blob = new Blob([data], { type:'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'piano-recording.json';
  document.body.append(a); a.click(); URL.revokeObjectURL(a.href); a.remove();
});

/* ===== tabs (визуально) ===== */
const tabInteractive = document.getElementById('tabInteractive');
const tabPrepared   = document.getElementById('tabPrepared');
function setMode(mode) {
  document.body.dataset.mode = mode; // 'interactive' | 'prepared'
  if (mode === 'interactive') {
    tabInteractive.classList.add('tab--active');
    tabPrepared.classList.remove('tab--active');
    // при возврате в интерактивный — останавливаем плеер
    player.stop();
  } else {
    tabPrepared.classList.add('tab--active');
    tabInteractive.classList.remove('tab--active');
    // при входе в prepared — выключаем запись, если была
    if (btnStopRec && !btnStopRec.disabled) {
      recorder.stop('My Song');   // без присваивания, иначе no-unused-vars
      setRecUI(false);
    }
  }
}

tabInteractive.addEventListener('click', () => setMode('interactive'));
tabPrepared.addEventListener('click',   () => setMode('prepared'));

const player = new Player(audio, {
  onProgress: (p) => {
    const el = document.getElementById('progress');
    if (el) el.value = p;
  },
  onNoteOn: (note) => {
    const key = toSharpName(note);
    const k = document.querySelector(`[data-note="${key}"]`);
    if (k) k.classList.add('active');
  },
  onNoteOff: (note) => {
    const key = toSharpName(note);
    const k = document.querySelector(`[data-note="${key}"]`);
    if (k) k.classList.remove('active');
  },

  // ⬇⬇⬇ добавлено
  onUpcoming: (upcoming, windowMs) => {
    renderUpcoming(upcoming, windowMs);
  },
  upcomingWindowMs: 2000
});

// Prepared UI элементы
const fileInput  = document.getElementById('fileInput');
const songSelect = document.getElementById('songSelect');
const btnPlay    = document.getElementById('btnPlay');
const btnPause   = document.getElementById('btnPause');
const btnStop    = document.getElementById('btnStop');
const speedRange = document.getElementById('speedRange');

const songs = new Map(); // name -> json

if (fileInput) {
  fileInput.addEventListener('change', async () => {
    const files = Array.from(fileInput.files || []);
    for (const f of files) {
      const txt = await f.text();
      try {
        const json = JSON.parse(txt);
        if (!json || !Array.isArray(json.notes)) continue;
        const name = json.name || f.name;
        songs.set(name, json);
      } catch (_) { /* пропускаем некорректные */ }
    }
    // обновить список
    if (songSelect) {
      songSelect.innerHTML = '';
      for (const name of songs.keys()) {
        const opt = document.createElement('option');
        opt.value = name;
        opt.textContent = name;
        songSelect.appendChild(opt);
      }
      if (songSelect.options.length) {
        const first = songs.get(songSelect.value);
        if (first) player.load(first);
      }
    }
  });
}

if (songSelect) {
  songSelect.addEventListener('change', () => {
    const s = songs.get(songSelect.value);
    if (s) player.load(s);
  });
}

if (btnPlay) btnPlay.addEventListener('click', () => player.play());
if (btnPause) btnPause.addEventListener('click', () => player.pause());
if (btnStop) btnStop.addEventListener('click', () => player.stop());
if (speedRange) {
  speedRange.addEventListener('input', () => {
    const v = parseFloat(speedRange.value) || 1;
    player.setSpeed(v);
  });
}

// При стопе — чистим overlay (добавочный слушатель, не мешает твоему)
if (btnStop) {
  btnStop.addEventListener('click', clearUpcoming);
}

// При переключении трека — чистим overlay
if (songSelect) {
  songSelect.addEventListener('change', clearUpcoming);
}

// После импорта файлов (когда список песен обновлён) — тоже чистим
if (fileInput) {
  fileInput.addEventListener('change', clearUpcoming);
}
