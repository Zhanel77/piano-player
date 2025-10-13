// audio.js
export class AudioEngine {
  constructor() {
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.active = new Map();
  }
  static noteToFreq(note) {
    const SEMI = { C:0,'C#':1,D:2,'D#':3,E:4,F:5,'F#':6,G:7,'G#':8,A:9,'A#':10,B:11 };
    const [, l, sharp, oct] = note.match(/^([A-G])(#?)(\d)$/);
    const midi = (Number(oct) + 1) * 12 + SEMI[l + sharp];
    return 440 * Math.pow(2, (midi - 69) / 12);
  }
  noteOn(note) {
    if (this.active.has(note)) return;
    const t = this.ctx.currentTime;
    const f = AudioEngine.noteToFreq(note);
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'sawtooth'; osc2.type = 'sawtooth';
    osc1.frequency.value = f * Math.pow(2, -3/1200);
    osc2.frequency.value = f * Math.pow(2, +3/1200);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.setValueAtTime(2400, t); filter.Q.value = 0.8;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.22, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.12, t + 0.10);
    gain.gain.exponentialRampToValueAtTime(0.04, t + 0.60);

    osc1.connect(filter); osc2.connect(filter);
    filter.connect(gain).connect(this.ctx.destination);
    osc1.start(t); osc2.start(t);

    this.active.set(note, { osc1, osc2, filter, gain });
  }
  noteOff(note) {
    const h = this.active.get(note);
    if (!h) return;
    const t = this.ctx.currentTime;
    h.gain.gain.setTargetAtTime(0.0001, t, 0.12);
    h.osc1.stop(t + 0.5);
    h.osc2.stop(t + 0.5);
    this.active.delete(note);
  }
}

export function unlockAudioContext(ctx) {
  if (ctx.state === 'running') return;
  const tryResume = () => ctx.resume();
  const onGesture = async () => {
    try { await tryResume(); } finally {
      if (ctx.state === 'running') {
        window.removeEventListener('pointerdown', onGesture);
        window.removeEventListener('keydown', onGesture);
        window.removeEventListener('touchend', onGesture);
      }
    }
  };
  window.addEventListener('pointerdown', onGesture);
  window.addEventListener('keydown', onGesture);
  window.addEventListener('touchend', onGesture);
  tryResume();
}
