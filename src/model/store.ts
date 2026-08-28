import { create } from 'zustand'
import { startOfDay, addDays } from 'date-fns'
import { Activity, Milestone, TimelineConfig, Tool } from './types'
import { saveToStorage, loadFromStorage, buildConfig } from './persistence'

// ── Demo seed activities (shown to first-time users on an empty canvas) ───────

function makeSeedActivities(): Activity[] {
  const today = startOfDay(new Date())
  const d = (offset: number) => addDays(today, offset)
  return [
    // Row 0 — two activities on the same row
    {
      id: 'seed-1',
      label: 'Click and drag to create',
      startDate: d(2),
      endDate:   d(9),
      row: 0,
      color: '#4f7fe8',
    },
    {
      id: 'seed-2',
      label: 'Click to select, move, or delete',
      startDate: d(12),
      endDate:   d(18),
      row: 0,
      color: '#e8744f',
    },
    // Row 1 — single-day bar to show short activities
    {
      id: 'seed-3',
      label: 'Make them short or long',
      startDate: d(5),
      endDate:   d(5),
      row: 1,
      color: '#5db85d',
    },
    // Row 2 — visually separated, slightly offset horizontally
    {
      id: 'seed-4',
      label: 'Double-click to rename',
      startDate: d(10),
      endDate:   d(16),
      row: 2,
      color: '#a855f7',
    },
  ]
}

// ── Initial state from persistence ───────────────────────────────────────────

const BASE_CONFIG = { dayWidth: 48, rowHeight: 44, rowCount: 14 } as const

function getInitialState(): {
  isDirty: boolean
  activities: Activity[]
  config: TimelineConfig
} {
  const saved = loadFromStorage()

  // No save, or user never touched the schedule → show a fresh seed
  if (!saved || !saved.isDirty) {
    const activities = makeSeedActivities()
    return {
      isDirty: false,
      activities,
      config: buildConfig(activities, false, BASE_CONFIG),
    }
  }

  // User owns this schedule → restore it, adjusting viewport if all in past
  return {
    isDirty: true,
    activities: saved.activities,
    config: buildConfig(saved.activities, true, BASE_CONFIG),
  }
}

// ── Store ─────────────────────────────────────────────────────────────────────

const MAX_HISTORY = 50

interface DrawState {
  startX: number
  currentX: number
  row: number
}

interface ScheduleStore {
  config: TimelineConfig
  activities: Activity[]
  milestones: Milestone[]
  history: Activity[][]   // undo stack — each entry is a full activities snapshot
  isDirty: boolean        // true once the user has made any change
  selectedIds: string[]
  hoveredId: string | null
  activeTool: Tool
  drawing: DrawState | null

  setConfig: (updates: Partial<TimelineConfig>) => void
  addActivity: (activity: Activity) => void
  updateActivity: (id: string, updates: Partial<Activity>) => void
  batchUpdateActivities: (updates: Array<{ id: string } & Partial<Activity>>) => void
  removeActivity: (id: string) => void
  removeActivities: (ids: string[]) => void
  undo: () => void
  setSelected: (ids: string[]) => void
  setHovered: (id: string | null) => void
  setActiveTool: (tool: Tool) => void
  setDrawing: (state: DrawState | null) => void
}

/** Push current activities onto the history stack before any mutation. */
function withHistory(activities: Activity[], history: Activity[][]): Activity[][] {
  return [...history.slice(-MAX_HISTORY), activities]
}

/**
 * Wraps a state update that mutates activities.
 * Marks the schedule as dirty and persists to localStorage.
 */
function dirtyUpdate(
  s: ScheduleStore,
  next: Activity[],
): Partial<ScheduleStore> {
  saveToStorage(true, next)
  return {
    history:     withHistory(s.activities, s.history),
    activities:  next,
    isDirty:     true,
  }
}

const initial = getInitialState()

export const useScheduleStore = create<ScheduleStore>((set) => ({
  config:      initial.config,
  activities:  initial.activities,
  milestones:  [],
  history:     [],
  isDirty:     initial.isDirty,
  selectedIds: [],
  hoveredId:   null,
  activeTool:  'draw',
  drawing:     null,

  setConfig: (updates) =>
    set((s) => ({ config: { ...s.config, ...updates } })),

  addActivity: (activity) =>
    set((s) => dirtyUpdate(s, [...s.activities, activity])),

  updateActivity: (id, updates) =>
    set((s) => dirtyUpdate(
      s,
      s.activities.map((a) => (a.id === id ? { ...a, ...updates } : a)),
    )),

  batchUpdateActivities: (updates) =>
    set((s) => {
      const map = new Map(updates.map(u => [u.id, u]))
      return dirtyUpdate(
        s,
        s.activities.map(a => {
          const upd = map.get(a.id)
          return upd ? { ...a, ...upd } : a
        }),
      )
    }),

  removeActivity: (id) =>
    set((s) => dirtyUpdate(s, s.activities.filter((a) => a.id !== id))),

  removeActivities: (ids) =>
    set((s) => ({
      ...dirtyUpdate(s, s.activities.filter((a) => !ids.includes(a.id))),
      selectedIds: s.selectedIds.filter((id) => !ids.includes(id)),
    })),

  undo: () =>
    set((s) => {
      if (s.history.length === 0) return s
      const activities = s.history[s.history.length - 1]
      // Keep isDirty: true — undo doesn't reset ownership
      saveToStorage(true, activities)
      return {
        activities,
        history:     s.history.slice(0, -1),
        selectedIds: [],
        hoveredId:   null,
      }
    }),

  setSelected:    (ids)    => set({ selectedIds: ids }),
  setHovered:     (id)     => set({ hoveredId: id }),
  setActiveTool:  (tool)   => set({ activeTool: tool }),
  setDrawing:     (drawing) => set({ drawing }),
}))
