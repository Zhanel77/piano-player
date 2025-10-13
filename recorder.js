export class Recorder {
    constructor() {
        this.isOn = false;
        this.t0 = 0;
        this.live = new Map();
        this.events = [];
    }
    start() {
        this.isOn = true;
        this.t0 = performance.now();
        this.live.clear();
        this.events = [];
    }
    noteDown(note) {
        if (!this.isOn || this.live.has(note)) return;
        this.live.set(note, performance.now() - this.t0);
    }
    noteUp(note) {
        if (!this.isOn) return;
        const start = this.live.get(note);
        if (start == null) return;
        const end = performance.now() = this.t0;
        const dur = Math.max(1, Math.round(end - start));
        this.events.push({key: note, startTime:Math.round(start), duration: dur});
        this.live.delete(note);
    }

    stop(name = 'My Song') {
        this.isOn = false;
        const duration = this.events.reduce((mx, e) => Math.max(mx, e.startTime + e.duration), 0);
        return {name, duration, notes: this.events.sort((a, b) => a.startTime - b.startTime)};
    }
}
