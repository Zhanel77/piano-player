'use strict';

// ===== helpers: ноты и диапазон =====
const WHITE_ORDER = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const BLACK_AFTER = new Set(['C', 'D', 'F', 'G', 'A']); // после каких белых есть чёрные

function* noteRange(from, to) {
  // from="C3", to="E5"
  const parse = (s) => [s.replace(/\d/, ''), Number(s.match(/\d/)[0])];
  let [l, o] = parse(from);
  const [lend, oend] = parse(to);

  while (true) {
    yield l + o; // напр. "C3"
    if (l === lend && o === oend) break;
    const idx = WHITE_ORDER.indexOf(l);
    if (idx === WHITE_ORDER.length - 1) { l = 'C'; o += 1; } else { l = WHITE_ORDER[idx + 1]; }
  }
}

// ===== построение DOM =====
const piano = document.getElementById('piano');

// 1) добавляем белые клавиши C3..E5
const whites = [];
for (const note of noteRange('C3', 'E5')) {
  const w = document.createElement('div');
  w.className = 'white';
  w.dataset.note = note;
  const label = document.createElement('span');
  label.className = 'wlabel';
  label.textContent = note.replace(/\d/, ''); // только буква
  w.appendChild(label);
  piano.appendChild(w);
  whites.push(w);

  // если после этой белой есть чёрная — добавим заготовку (пока без left)
  const letter = note.replace(/\d/, '');
  if (BLACK_AFTER.has(letter)) {
    const sharp = `${letter}#${note.at(-1)}`; // "C" + "#" + "3" => "C#3"
    const b = document.createElement('div');
    b.className = 'black';
    b.dataset.note = sharp;
    b.dataset.after = note; // привязываем к белой
    const bl = document.createElement('span');
    bl.className = 'blabel';
    bl.textContent = `${letter}#`;
    b.appendChild(bl);
    piano.appendChild(b); // чёрные тоже дети .piano (absolute)
  }
}

// 2) расставляем чёрные точно между белыми
function layoutBlackKeys() {
  const map = Object.fromEntries(whites.map((w) => [w.dataset.note, w]));
  const blacks = Array.from(piano.querySelectorAll('.black'));
  const K = 0.66; // сдвиг вправо от белой; 0.64–0.70 подстраивается

  blacks.forEach((b) => {
    const anchor = map[b.dataset.after];
    if (!anchor) return;
    b.style.left = (anchor.offsetLeft + anchor.offsetWidth * K) + 'px';
  });
}
window.addEventListener('load', layoutBlackKeys);
window.addEventListener('resize', layoutBlackKeys);
