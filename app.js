'use strict';

/* 1) ЗВУК: AudioEngine*/
class AudioEngine {
  constructor() {
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.active = new Map(); 
  }

  static noteToFreq(note) {
    
    const SEMI = { C:0,'C#':1,D:2,'D#':3,E:4,F:5,'F#':6,G:7,'G#':8,A:9,'A#':10,B:11 };
    const m = note.match(/^([A-G])(#?)(\d)$/);
    const name = m[1] + m[2];
    const oct  = Number(m[3]);
    const midi = (oct + 1) * 12 + SEMI[name]; 
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  noteOn(note) {
    if (this.active.has(note)) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle'; 
    osc.frequency.value = AudioEngine.noteToFreq(note);

    const t = this.ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.18, t + 0.01); 
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t);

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

const audio = new AudioEngine();

function unlockAudioContext(ctx) {
  if (ctx.state === 'running') return;
  const tryResume = () => ctx.resume();

  const onFirstGesture = async () => {
    try {
      await tryResume();
    } finally {
      if (ctx.state === 'running') {
        window.removeEventListener('pointerdown', onFirstGesture);
        window.removeEventListener('keydown', onFirstGesture);
        window.removeEventListener('touchend', onFirstGesture);
      }
    }
  };

  window.addEventListener('pointerdown', onFirstGesture);
  window.addEventListener('keydown', onFirstGesture);
  window.addEventListener('touchend', onFirstGesture);

  tryResume();
}

/* 2) КЛАВИАТУРА */
const WHITE_ORDER = ['C','D','E','F','G','A','B'];
const BLACK_AFTER = new Set(['C','D','F','G','A']);

function* noteRange(from,to){
  let note = from[0];
  let oct  = +from.slice(1);
  const [endNote,endOct] = [to[0], +to.slice(1)];

  while(true){
    yield note + oct;
    if (note === endNote && oct === endOct) break;
    const i = WHITE_ORDER.indexOf(note);
    if (i === WHITE_ORDER.length - 1) { note = 'C'; oct++; }
    else { note = WHITE_ORDER[i + 1]; }
  }
}

const piano = document.querySelector('.piano');
const whites = [];

for (const n of noteRange('C3','E5')) {

  const w = document.createElement('div');
  w.className = 'white';
  w.dataset.note = n;
  w.innerHTML = `<span class="wlabel">${n[0]}</span>`;
  piano.appendChild(w);
  whites.push(w);


  if (BLACK_AFTER.has(n[0])) {
    const b = document.createElement('div');
    b.className = 'black';
    b.dataset.note  = `${n[0]}#${n.slice(1)}`;
    b.dataset.after = n; 
    b.innerHTML = `<span class="blabel">${n[0]}#</span>`;
    piano.appendChild(b);
  }
}

function layoutBlackKeys() {
  const map = Object.fromEntries(whites.map(w => [w.dataset.note, w]));
  document.querySelectorAll('.black').forEach(b => {
    const anchor = map[b.dataset.after];
    if (!anchor) return;
    b.style.left = `${anchor.offsetLeft + anchor.offsetWidth * 0.66}px`;
  });
}
window.addEventListener('load', layoutBlackKeys);
window.addEventListener('resize', layoutBlackKeys);

/* 3) Интерактивность*/
function noteOnVisual(note){
  const el = piano.querySelector(`[data-note="${note}"]`);
  if (el) el.classList.add('active');
  unlockAudioContext(audio.ctx); 
  audio.noteOn(note);
}
function noteOffVisual(note){
  const el = piano.querySelector(`[data-note="${note}"]`);
  if (el) el.classList.remove('active');
  audio.noteOff(note);
}

// мышь/тач
function bindPointer(el){
  const note = el.dataset.note;
  el.addEventListener('pointerdown', e=>{
    el.setPointerCapture(e.pointerId);
    noteOnVisual(note);
  });
  ['pointerup','pointercancel','pointerleave'].forEach(type=>{
    el.addEventListener(type, ()=>noteOffVisual(note));
  });
}
document.querySelectorAll('[data-note]').forEach(bindPointer);

// клавиатура
const KEYBOARD_TO_NOTE = {
  q:'C3','2':'C#3',w:'D3','3':'D#3',e:'E3',
  r:'F3','5':'F#3',t:'G3','6':'G#3',y:'A3',
  '7':'A#3',u:'B3',i:'C4','9':'C#4',o:'D4',
  '0':'D#4',p:'E4',z:'F4',s:'F#4',x:'G4',
  d:'G#4',c:'A4',f:'A#4',v:'B4',b:'C5',
  h:'C#5',n:'D5',j:'D#5',m:'E5'
};

const downKeys = new Set();

window.addEventListener('keydown', e=>{
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  const note = KEYBOARD_TO_NOTE[k];
  if (!note) return;
  e.preventDefault();
  if (downKeys.has(k)) return;
  downKeys.add(k);
  noteOnVisual(note);
});
window.addEventListener('keyup', e=>{
  const k = e.key.toLowerCase();
  const note = KEYBOARD_TO_NOTE[k];
  if (!note) return;
  downKeys.delete(k);
  noteOffVisual(note);
});
