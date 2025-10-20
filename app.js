// app.js
import { AudioEngine, unlockAudioContext } from './audio.js';
import { Recorder } from './recorder.js';
import { KEYBOARD_TO_NOTE } from './keys.js';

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

/* ===== interaction ===== */
const audio = new AudioEngine();
const recorder = new Recorder();

const statusText = document.getElementById('statusText');

function noteOnVisual(note){
  const el = piano.querySelector(`[data-note="${note}"]`);
  if (el) el.classList.add('active');
  unlockAudioContext(audio);   // безопасно
  audio.noteOn(note);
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

function setRecUI(active){
  btnRecord.disabled   = active;
  btnStopRec.disabled  = !active;
  btnDownload.disabled = active;
  if (statusText) statusText.textContent = active ? 'Recording…' : 'Ready';
}

btnRecord.addEventListener('click', ()=>{
  recorder.start();
  setRecUI(true);
});
btnStopRec.addEventListener('click', ()=>{
  const json = recorder.stop('My Song');
  setRecUI(false);
  // кладём в data атрибут для кнопки скачивания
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
tabInteractive.addEventListener('click', ()=>{
  tabInteractive.classList.add('tab--active');
  tabPrepared.classList.remove('tab--active');
});
tabPrepared.addEventListener('click', ()=>{
  // Prepared скрыт, просто визуально переключим
  tabPrepared.classList.add('tab--active');
  tabInteractive.classList.remove('tab--active');
});
