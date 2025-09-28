/* Шаг 1: только подсветка нажатия мышью/тачем, без звука */
(function(){
  const piano = document.getElementById('piano');
  const whites = [...piano.querySelectorAll('.white')];
  const blacks = [...piano.querySelectorAll('.black')];

  function activate(el){ el.classList.add('active'); }
  function deactivate(el){ el.classList.remove('active'); }

  function bindKey(el){
    el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); activate(el); });
    el.addEventListener('pointerup',   () => deactivate(el));
    el.addEventListener('pointercancel', () => deactivate(el));
    el.addEventListener('pointerleave',  () => deactivate(el));
  }
  whites.forEach(bindKey);
  blacks.forEach(bindKey);

  // Переключение панелей (чтобы уже было визуально)
  const btnInteractive = document.getElementById('btnInteractive');
  const btnPrepared = document.getElementById('btnPrepared');
  const panelI = document.getElementById('panelInteractive');
  const panelP = document.getElementById('panelPrepared');

  btnInteractive.addEventListener('click', () => {
    btnInteractive.classList.add('btn-primary');
    btnPrepared.classList.remove('btn-primary');
    panelI.classList.add('panel-active');
    panelP.classList.remove('panel-active');
  });
  btnPrepared.addEventListener('click', () => {
    btnPrepared.classList.add('btn-primary');
    btnInteractive.classList.remove('btn-primary');
    panelP.classList.add('panel-active');
    panelI.classList.remove('panel-active');
  });
})();
