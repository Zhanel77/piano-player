# PianoPlayer

An interactive, browser-based piano that you can **play live**, **record**, and **play back from JSON** — built with **vanilla HTML/CSS/JS** and the **Web Audio API**.

---

## ✨ Features

* **Virtual keyboard** (≥ 2 octaves, C3–E5) with clear black/white styling
* **Live play** via mouse/touch and **keyboard mapping** (see table below)
* **Recording** of key down/up events with **precise timing**
* **Export** your performance to **JSON** (spec below)
* **Prepared Mode**: load JSON songs, **play/pause/stop**, **speed control**
* **Progress bar** and **upcoming notes** overlay
* **Responsive** layout (desktop, tablet, phone)
* **No external libraries** — just plain JS, CSS, HTML

---

## 🎯 Learning Objectives

HTML/CSS · Responsive Design · DOM Manipulation · Browser & Keyboard Events · Web Audio API · File System (download) · JSON Handling · State Management · UI Design

---

## 🧠 Context

> *“The web browser is not just a document viewer – it’s a powerful application platform.”* — Tim Berners-Lee

Modern browsers expose rich APIs (Audio, File, Events) that enable building real musical tools. **pianoplayer** demonstrates both **real-time performance** and **automated playback** from data.

---

## 📦 Project Structure

```text
piano-player/
├─ index.html
├─ src/
│  ├─ js/
│  │  ├─ app.js        # build UI, wiring, interactions
│  │  ├─ audio.js      # Web Audio engine (polyphony, ADSR, reverb/comp)
│  │  ├─ player.js     # prepared-mode scheduler (play/pause/stop/speed)
│  │  ├─ recorder.js   # recording key down/up with timing
│  │  └─ keys.js       # keyboard mapping (q..m → C3..E5)
│  ├─ css/
│  │  └─ styles.css    # visual design + responsive + highlights
│  └─ songs/
│     └─ test-song.json
├─ .eslintrc.json      # strict rules (see below)
├─ .gitignore
├─ package.json
└─ package-lock.json
```

> If your files are still in root, you can use this layout later; paths in `index.html` would be:
>
> ```html
> <link rel="stylesheet" href="src/css/styles.css">
> <script type="module" src="src/js/app.js"></script>
> ```

---

## ▶️ Getting Started

```bash
# install dev tools (ESLint only)
npm ci

# lint (must be clean for grading)
npm run lint

# run locally
# open index.html in your browser (e.g., VS Code "Live Server" or just double-click)
```

**Keyboard Mapping** (exactly as required):

| Key | Note | Key | Note |
| --- | ---- | --- | ---- |
| q   | C3   | 0   | D#4  |
| 2   | C#3  | p   | E4   |
| w   | D3   | z   | F4   |
| 3   | D#3  | s   | F#4  |
| e   | E3   | x   | G4   |
| r   | F3   | d   | G#4  |
| 5   | F#3  | c   | A4   |
| t   | G3   | f   | A#4  |
| 6   | G#3  | v   | B4   |
| y   | A3   | b   | C5   |
| 7   | A#3  | h   | C#5  |
| u   | B3   | n   | D5   |
| i   | C4   | j   | D#5  |
| 9   | C#4  | m   | E5   |
| o   | D4   |     |      |

---

## 📝 Recording JSON Format

```json
{
  "name": "My Song",
  "duration": 12500,
  "notes": [
    { "key": "C4", "startTime": 0, "duration": 500 },
    { "key": "E4", "startTime": 500, "duration": 1000 }
  ]
}
```

* `key`: note name (`C#4` etc.),
* `startTime`: ms from recording start,
* `duration`: ms length of the note.

---

## 🎛️ Modes

### Interactive Mode

* Play with mouse/touch/keyboard
* Keys **highlight** when pressed
* **Record** button starts capture; **Stop** finalizes JSON and enables **Download**
* Status shows **Recording…**

### Prepared Mode

* Load one or more JSON files
* Controls: **Play**, **Pause**, **Stop**, **Speed**
* **Progress bar** + visual **upcoming notes**
* Keys highlight exactly as scheduled

---

## 🎨 Visual / UX

* Clear black/white key contrast & professional shadows
* Smooth press animations; distinct **active** highlight for white/black keys
* **Responsive**: scales keys; horizontal scroll on very narrow screens; labels remain readable
* Optional flat card style (no heavy background) available via CSS rule

---

## 🔊 Audio

* Web Audio polyphonic engine (multiple voices)
* Proper **attack/decay/release** (no clicks)
* Handles multiple simultaneous notes smoothly
* Speed control in prepared playback
* Basic reverb/compressor for stable loudness (no clipping)

---

## ✅ General Criteria Compliance

* **Vanilla** HTML/CSS/JS — **no external packages/CDNs** in runtime
* **No console errors** in modern browsers (Chrome/Firefox/Safari)
* ESLint strict rules (required by the assignment):

```json
{
  "semi": "error",
  "no-console": "error",
  "no-unused-vars": "error",
  "no-var": "error",
  "no-undef": "error"
}
```

**Scripts**:

```json
{
  "scripts": {
    "lint": "eslint . --ext .js --max-warnings=0",
    "lint:fix": "eslint . --ext .js --fix --max-warnings=0"
  },
  "devDependencies": {
    "eslint": "^8.57.1"
  }
}
```

> Grading tip: run `npm run lint` before every commit; it must finish cleanly (no warnings either).

---

## 🧪 How To Test

1. **Interactive**: press mouse/keys; verify highlights + sound + multi-press.
2. **Recording**: Record → play some notes → Stop → Download → open JSON.
3. **Prepared**: load JSON(s) → Play/Pause/Stop → adjust **Speed** → watch **Progress** and **upcoming** markers.
4. **Responsive**: resize to tablet/phone; keyboard remains usable (scroll if narrow).
5. **Lint**: `npm run lint` → no output = perfect.
6. **Browsers**: try Chrome, Firefox, Safari; the console stays clean.

---

## 📚 Resources

* MDN: Web Audio API Guide
* File System Access / download blobs
* JavaScript Timing (RAF + timeouts)

---

## 💻 Author
* Kuandyk Zhanel
* Alem school project
* Student from 2025 - apr(18)
