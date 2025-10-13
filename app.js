'use strict';

class AudioEngine {
  constructor() {
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.active = new Map();
  }
  static noteToFreq(note) {
    const map = {C:0,'C#':1,D:2,'D#':3,E:4,F:5,'F#':6,G:7,'G#':8,A:9,'A#':10,B:11};
    const [, l, sharp, oct] = note.match(/([A-G])(#?)(\d)/);
    const semitone = map[l + sharp] + (Number(oct) - 4) * 12;
    return 440 * Math.pow(2, (semitone - 9) / 12);
  }
  noteOn(note) {
    if (this.active.has(note)) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';                
    osc.frequency.value = AudioEngine.noteToFreq(note);
    gain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.2, this.ctx.currentTime + 0.01); 
    osc.connect(gain).connect(this.ctx.destination);
    osc.start();
    this.active.set(note, { osc, gain });
  }
  noteOff(note) {
    const h = this.active.get(note);
    if (!h) return;
    const t = this.ctx.currentTime;
    h.gain.gain.setTargetAtTime(0.0001, t, 0.08); 
    h.osc.stop(t + 0.35);
    this.active.delete(note);
  }
}


const WHITE_ORDER = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const BLACK_AFTER = new Set(['C', 'D', 'F', 'G', 'A']);

function* noteRange(from, to) {
  let note = from[0];
  let octave = +from.slice(1);
  const [endNote, endOctave] = [to[0], +to.slice(1)];

  while (true) {
    yield note + octave;
    if (note === endNote && octave === endOctave) break;

    const i = WHITE_ORDER.indexOf(note);
    if (i === WHITE_ORDER.length - 1) { note = 'C'; octave++; }
    else { note = WHITE_ORDER[i + 1]; }
  }
}

const piano = document.querySelector('.piano');

const whites = [];
for (const note of noteRange('C3', 'E5')) {
  const white = document.createElement('div');
  white.className = 'white';
  white.dataset.note = note;
  white.innerHTML = `<span class="wlabel">${note[0]}</span>`;
  piano.appendChild(white);
  whites.push(white);

  if (BLACK_AFTER.has(note[0])) {
    const black = document.createElement('div');
    black.className = 'black';
    black.dataset.note = `${note[0]}#${note.slice(1)}`;
    black.dataset.after = note; 
    black.innerHTML = `<span class="blabel">${note[0]}#</span>`;
    piano.appendChild(black);
  }
}

function layoutBlackKeys() {
  const map = Object.fromEntries(whites.map(w => [w.dataset.note, w]));
  const blacks = document.querySelectorAll('.black');

  blacks.forEach(b => {
    const anchor = map[b.dataset.after];
    if (!anchor) return;
    b.style.left = `${anchor.offsetLeft + anchor.offsetWidth * 0.66}px`;
  });
}

window.addEventListener('load', layoutBlackKeys);
window.addEventListener('resize', layoutBlackKeys);

const audio = new AudioEngine();

function noteOnVisual(note) {
  const el=piano.querySelector(`[data-note="${note}"]`);
  if (el) el.classList.add('active');
  audioUnlock();
  audio.noteOn(note);
}

function noteOffVisual(note) {
  const el = piano.querySelector(`[data-note="${note}"]`);
  if (el) el.classList.remove('active');
  audio.noteOff(note);
}

function bindPointer(el) {
  const note = el.dataset.note;
  el.addEventListener('pointerdown', e => {
    el.setPointerCapture(e.pointerId);
    noteOnVisual(note);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => {
    el.addEventListener(ev, () => noteOffVisual(note));
  });
}

document.querySelectorAll('[data-note]').forEach(bindPointer);

const KEYBOARD_TO_NOTE={
  q:'C3','2':'C#3',w:'D3','3':'D#3',e:'E3',
  r:'F3','5':'F#3',t:'G3','6':'G#3',y:'A3',
  '7':'A#3',u:'B3',i:'C4','9':'C#4',o:'D4',
  '0':'D#4',p:'E4',z:'F4',s:'F#4',x:'G4',
  d:'G#4',c:'A4',f:'A#4',v:'B4',b:'C5',
  h:'C#5',n:'D5',j:'D#5',m:'E5'
};

const downKeys = new Set();

window.addEventListener('keydown', e => {
  if(e.repeat) return;
  const k = e.key.toLowerCase();
  const note = KEYBOARD_TO_NOTE[k];
  if (!note) return;
  e.preventDefault();
  if (downKeys.has(k)) return;
  downKeys.add(k);
  noteOnVisual(note);
});

window.addEventListener('keyup', e => {
  const k = e.key.toLowerCase();
  const note = KEYBOARD_TO_NOTE[k];
  if (!note) return;
  downKeys.delete(k);
  noteOffVisual(note);
});


