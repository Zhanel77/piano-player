'use strict';


const piano = document.getElementById('piano');

['C','D','E','F','G','A','B'].forEach(note => {
  const key = document.createElement('div');
  key.className = 'white';
  key.textContent = note;
  piano.appendChild(key);
});
