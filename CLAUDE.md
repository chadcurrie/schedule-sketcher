# Schedule Sketcher — Claude Context

## What this is

A "reverse Gantt" canvas drawing tool. The user draws horizontal bars on a time-indexed SVG canvas; the tool derives date metadata from bar position and size rather than requiring date entry first. Goal is fast visual sketching of project timelines. The experience is draw-first, details-second.

## Dev setup

```
npm install
npm run dev        # runs on http://localhost:5175
```

Stack: **Vite 6 + React 19 + TypeScript 5.7 + Tailwind v4 + Zustand 5 + date-fns 4**

No component libraries (no shadcn, MUI, Radix, etc.). All UI built directly with Tailwind utilities.

## Project structure

```
src/
  model/
    types.ts          — Activity, TimelineConfig, Tool types
    store.ts          — Zustand store (activities, undo history, selection, tool)
    dateUtils.ts      — dateToX, xToDate, activityWidth, workDays
    colorGen.ts       — nextActivityColor(), textOnFill()
    colors.ts         — ACTIVITY_COLORS legacy palette (mostly superseded by hex colors)
  canvas/
    Canvas.tsx        — SVG canvas, all interaction logic (draw, drag, resize, pan, marquee)
    Grid.tsx          — date axis + day column grid lines, AXIS_HEIGHT export
    ActivityBar.tsx   — single activity bar (body, selection ring, label, resize handles)
  ui/
    Toolbar.tsx       — top bar: brand left, segmented tool switcher centered, theme toggle right
    Sidebar.tsx       — right panel: activity list with inline rename
    useTheme.ts       — light/dark toggle, persists to localStorage
  index.css           — Tailwind v4 @theme tokens (CSS custom properties), dark mode overrides, keyframes
  main.tsx            — mounts App
  App.tsx             — layout shell: Toolbar + Canvas + Sidebar
```

## Architecture decisions

### Coordinate system
- `config.startDate` is the date at `x = 0` (world coordinates)
- `panX` offsets the canvas: screen_x = world_x − panX
- `dayWidth` is pixels per day (zoom level, currently 48px)
- `endDate` is **inclusive** — the last day the bar covers
- Bar width = `(calendarDays) * dayWidth` where `calendarDays = differenceInCalendarDays(end, start) + 1`
- `x2` during drawing is the right edge of the last day, so `endDate = xToDate(x2 − dayWidth)`

### Row layout
- Rows are zero-indexed swim lanes
- `rowHeight` = 44px; bars have 4px padding top/bottom inside the row
- `rowCount` is derived dynamically: `max(14, maxUsedRow + 4 + 1)` — always has breathing room below activities
- `AXIS_HEIGHT` (from Grid.tsx) is the pixel height of the date axis; bars start below it

### Tools
Three tools toggled via toolbar or keyboard shortcuts (V / D / H):
- **Select** (`'select'`): click to select, shift/cmd-click to multi-select, drag empty canvas for marquee selection, drag activities to move, drag resize handles to resize. Cannot draw new bars.
- **Draw** (`'draw'`): mousedown on empty canvas starts drawing a new bar. Selected activities can still be moved and resized.
- **Pan** (`'pan'`): mousedown on canvas drags the viewport. Activities are fully inert (no select, no move, no resize).

### Canvas interaction model
All active interactions (drawing, dragging, marquee) attach global `window` mousemove/mouseup listeners via `useEffect` gated on a boolean state flag (`isDrawing`, `isDragActive`, `isMarqueeActive`). This ensures mouse events are captured even when the pointer leaves the SVG.

Drag has a 4px threshold before committing — below threshold, mouseup is treated as a click.

`dragOccurredRef` suppresses the click handler after a real drag.

`skipNextClickRef` suppresses the SVG's deselect-on-click after a real marquee.

Edge-scroll: a RAF loop fires while drawing or dragging; `edgeVelocity()` returns a pan speed when the pointer is within 80px of the left/right edge.

### Label editing
Double-clicking a bar opens a floating `<input>` absolutely positioned over the bar. The input has `pointerEvents: 'none'` so it doesn't capture mouse events (keyboard focus still works). `commitEditRef` holds the always-current commit function so `handleMouseDown` can commit an in-progress edit before starting a new draw.

### Conflict detection
Drawing or dropping a bar onto an occupied row/date range triggers a reject animation (`shake-dissolve` keyframe) and snaps back to the original position. `hasOverlap()` checks date range + row intersection excluding the dragged activity ids.

### Undo
Store keeps a `history` stack (max 50) of full `activities[]` snapshots. Every mutation pushes to history. `Cmd+Z` / `Ctrl+Z` pops one level.

## Styling conventions

- **System UI font stack** — no custom fonts, no Google Fonts
- **CSS custom properties** for all colors via Tailwind v4 `@theme` block in `index.css`
- Light and dark mode both defined; toggle persists via `useTheme` hook + `localStorage`
- Color tokens: `--color-canvas`, `--color-surface`, `--color-surface-raised`, `--color-rim*`, `--color-ink*`, `--color-accent*`, `--color-weekend`, `--color-today`

## Portability

Project has no Indeed infrastructure dependencies. `npm install && npm run dev` is the full setup. Safe to zip and resume in any Claude Code environment.
