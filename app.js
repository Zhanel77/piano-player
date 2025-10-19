import { AudioEngine, unlockAudioContext } from './audio.js';
import { Recorder } from './recorder.js';
import { Player } from './player.js';
import { KEYBOARD_TO_NOTE } from './keys.js';

//генерация клавиатуры (C3..E5)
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

const piano = document.querySelector('.piano');
const whites = [];
for (const note of noteRange('C3','E5')) {
  const w = document.createElement('div');
  w.className='white'; w.dataset.note=note;
  w.innerHTML=`<span class="wlabel">${note[0]}</span>`;
  piano.appendChild(w); whites.push(w);
  if (BLACK_AFTER.has(note[0])) {
    const b = document.createElement('div');
    b.className='black';
    b.dataset.note=`${note[0]}#${note.slice(1)}`;
    b.dataset.after=note;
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
addEventListener('load', layoutBlackKeys);
addEventListener('resize', layoutBlackKeys);

// звук + запись
const audio = new AudioEngine();
const recorder = new Recorder();

function noteOnVisual(note){
  const el = piano.querySelector(`[data-note="${note}"]`);
  if (el) el.classList.add('active');
  unlockAudioContext(audio.ctx);
  audio.noteOn(note);
  recorder.noteDown(note);
}
function noteOffVisual(note){
  const el = piano.querySelector(`[data-note="${note}"]`);
  if (el) el.classList.remove('active');
  audio.noteOff(note);
  recorder.noteUp(note);
}

// указатель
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

// клавиатура
const downKeys = new Set();
addEventListener('keydown', e=>{
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  const note = KEYBOARD_TO_NOTE[k];
  if (!note) return;
  e.preventDefault();
  if (downKeys.has(k)) return;
  downKeys.add(k);
  noteOnVisual(note);
});
addEventListener('keyup', e=>{
  const k = e.key.toLowerCase();
  const note = KEYBOARD_TO_NOTE[k];
  if (!note) return;
  downKeys.delete(k);
  noteOffVisual(note);
});

// === UI управления записью и плеером
const btnRecord   = document.getElementById('btnRecord');
const btnStopRec  = document.getElementById('btnStopRec');
const btnDownload = document.getElementById('btnDownload');
const fileInput   = document.getElementById('fileInput');
const btnPlay     = document.getElementById('btnPlay');
const btnPause    = document.getElementById('btnPause');
const btnStop     = document.getElementById('btnStop');
const speedRange  = document.getElementById('speedRange');
const speedLabel  = document.getElementById('speedLabel');
const progressEl  = document.getElementById('progress');

function setRecUI(active){ btnRecord.disabled=active; btnStopRec.disabled=!active; btnDownload.disabled=active; }

btnRecord.addEventListener('click', ()=>{ recorder.start(); setRecUI(true); });
btnStopRec.addEventListener('click', ()=>{
  const json = recorder.stop('My Song');
  setRecUI(false);
  window._lastRecording = json;
  btnDownload.dataset.json = JSON.stringify(json);
});
btnDownload.addEventListener('click', ()=>{
  const data = btnDownload.dataset.json; if(!data) return;
  const blob = new Blob([data], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'piano-recording.json';
  document.body.append(a); a.click(); URL.revokeObjectURL(a.href); a.remove();
});

// плеер
const player = new Player(audio, {
  onStart: ()=>{ btnPause.disabled=false; btnStop.disabled=false; },
  onEnd:   ()=>{ btnPause.disabled=true;  btnStop.disabled=true;  },
  onProgress: (p)=>{ progressEl.value=p; },
  onNoteOn: (n)=>{ const el=piano.querySelector(`[data-note="${n}"]`); if(el) el.classList.add('active'); },
  onNoteOff:(n)=>{ const el=piano.querySelector(`[data-note="${n}"]`); if(el) el.classList.remove('active'); }
});

fileInput.addEventListener('change', async (e)=>{
  const f = e.currentTarget.files?.[0]; if(!f) return;
  const json = JSON.parse(await f.text());
  player.load(json); progressEl.value=0;
});

btnPlay.addEventListener('click', ()=>{
  if(!player.song && window._lastRecording) player.load(window._lastRecording);
  player.play();
});
btnPause.addEventListener('click', ()=>player.pause());
btnStop.addEventListener('click', ()=>{ player.stop(false); progressEl.value=0; });

speedRange.addEventListener('input', ()=>{
  const s = Number(speedRange.value);
  player.setSpeed(s); speedLabel.textContent = `${s.toFixed(1)}x`;
});

// === переключение вкладок "Interactive / Prepared" ===
const tabInteractive = document.getElementById('tabInteractive');
const tabPrepared   = document.getElementById('tabPrepared');

function setActiveTab(which){
  if (which === 'interactive'){
    tabInteractive.classList.add('tab--active');
    tabPrepared.classList.remove('tab--active');
  } else {
    tabPrepared.classList.add('tab--active');
    tabInteractive.classList.remove('tab--active');
  }
}

tabInteractive.addEventListener('click', ()=>setActiveTab('interactive'));
tabPrepared  .addEventListener('click', ()=>setActiveTab('prepared'));
