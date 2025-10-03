'use strict';

/* ========= Шаг 1: генерация клавиш C3..E5 ========= */
const WHITE_ORDER = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const BLACK_AFTER = new Set(['C', 'D', 'F', 'G', 'A']); // после этих белых есть диез

function* noteRange(from, to) {
  const parse = (s) => [s.replace(/\d/, ''), Number(s.match(/\d/)[0])];
  let [l, o] = parse(from);
  const [lend, oend] = parse(to);
  while (true) {
    yield l + o;
    if (l === lend && o === oend) break;
    const idx = WHITE_ORDER.indexOf(l);
    if (idx === WHITE_ORDER.length - 1) { l = 'C'; o += 1; } else { l = WHITE_ORDER[idx + 1]; }
  }
}

const piano = document.getElementById('piano');
const whites = [];

for (const note of noteRange('C3', 'E5')) {
  const w = document.createElement('div');
  w.className = 'white';
  w.dataset.note = note;
  const label = document.createElement('span');
  label.className = 'wlabel';
  label.textContent = note.replace(/\d/, '');
  w.appendChild(label);
  piano.appendChild(w);
  whites.push(w);

  const letter = note.replace(/\d/, '');
  if (BLACK_AFTER.has(letter)) {
    const b = document.createElement('div');
    b.className = 'black';
    b.dataset.note = `${letter}#${note.at(-1)}`;
    b.dataset.after = note;
    const bl = document.createElement('span');
    bl.className = 'blabel';
    bl.textContent = `${letter}#`;
    b.appendChild(bl);
    piano.appendChild(b);
  }
}

function layoutBlackKeys() {
  const map = Object.fromEntries(whites.map((w) => [w.dataset.note, w]));
  const blacks = Array.from(piano.querySelectorAll('.black'));
  const K = 0.66; // смещение чёрной между белыми
  blacks.forEach((b) => {
    const anchor = map[b.dataset.after];
    if (!anchor) return;
    b.style.left = `${anchor.offsetLeft + anchor.offsetWidth * K}px`;
  });
}
window.addEventListener('load', layoutBlackKeys);
window.addEventListener('resize', layoutBlackKeys);

/* ========= Шаг 2: интерактивность (без звука) ========= */
// визуальная подсветка
function noteOnVisual(note) {
  const el = piano.querySelector(`[data-note="${note}"]`);
  if (el) el.classList.add('active');
}
function noteOffVisual(note) {
  const el = piano.querySelector(`[data-note="${note}"]`);
  if (el) el.classList.remove('active');
}

// биндим указатели (мышь/тач) для каждой клавиши
function bindPointer(el) {
  const note = el.dataset.note;
  el.addEventListener('pointerdown', (e) => {
    el.setPointerCapture(e.pointerId);
    noteOnVisual(note);
  });
  // на любой уход пальца — отпускаем
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => {
    el.addEventListener(t, () => noteOffVisual(note));
  });
}
Array.from(piano.querySelectorAll('[data-note]')).forEach(bindPointer);

// поддержка клавиатуры (раскладка из ТЗ)
const KEYBOARD_TO_NOTE = {
  q: 'C3', '2': 'C#3', w: 'D3', '3': 'D#3', e: 'E3',
  r: 'F3', '5': 'F#3', t: 'G3', '6': 'G#3', y: 'A3',
  '7': 'A#3', u: 'B3', i: 'C4', '9': 'C#4', o: 'D4',
  '0': 'D#4', p: 'E4', z: 'F4', s: 'F#4', x: 'G4',
  d: 'G#4', c: 'A4', f: 'A#4', v: 'B4', b: 'C5',
  h: 'C#5', n: 'D5', j: 'D#5', m: 'E5'
};

// чтобы клавиши не «залипали»
const downKeys = new Set(); // физические клавиши (q,w,2,...)

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;      // игнор автоповтора
  const k = e.key.toLowerCase();
  const note = KEYBOARD_TO_NOTE[k];
  if (!note) return;
  e.preventDefault();
  if (downKeys.has(k)) return;
  downKeys.add(k);
  noteOnVisual(note);
});

window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  const note = KEYBOARD_TO_NOTE[k];
  if (!note) return;
  downKeys.delete(k);
  noteOffVisual(note);
});
