# Schedule Sketcher

A draw-first project timeline tool. Drag to place activities on a date grid — dates are inferred from position and size, not entered up front. Think of it as a reverse Gantt chart: sketch first, fill in details after.

**[Live demo →](https://chadcurrie.github.io/schedule-sketcher/)**

---

## What it does

Most scheduling tools make you enter dates before you can see anything. This one flips the order: draw a bar where it feels right, and the dates follow from where you put it.

The core question it answers: **what does this project actually look like as time?**

### How it works

- **Draw tool (D)** — click and drag on the canvas to create an activity bar; dates are inferred from position and width
- **Select tool (V)** — click to select, drag to move, drag the edges to resize; Delete/Backspace removes selected activities
- **Pan tool (H)** — click and drag to scroll the timeline
- **Double-click** any bar to rename it
- **Cmd/Ctrl+Z** to undo
- Activities on the same row can't overlap — dropping a bar onto an occupied slot rejects the move with an animation

Your work is automatically saved to the browser and restored when you come back.

---

## Stack

| | |
|---|---|
| Framework | Vite + React + TypeScript |
| Styling | Tailwind CSS v4 |
| State | Zustand |
| Dates | date-fns |
| Persistence | localStorage (no backend, no auth) |
| Deploy | GitHub Pages via GitHub Actions |

No component libraries — all UI is built directly with Tailwind utilities. Static output only — no server, no database, no login.

---

## Running locally

```bash
npm install
npm run dev
```

Runs at `http://localhost:5175/schedule-sketcher/`.

```bash
npm run build
```

Outputs to `dist/`. Push to `main` and GitHub Actions deploys to Pages automatically.

---

## Limitations

This is a personal experiment — built to explore an interaction idea, not a polished product or a formal case study.

**No persistence beyond your browser.** There's no database, no login, no account. Your schedule is stored in localStorage and lives only on the device you used to create it. Clear your browser data and it's gone. There's no sync, no backup, no sharing.

**No multi-file or multi-project support.** One schedule per browser. There's no way to name it, duplicate it, or switch between versions.
