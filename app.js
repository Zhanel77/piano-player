'use strict';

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
    black.dataset.after = note; // ✨ важная строка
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
