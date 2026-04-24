import { create } from 'zustand'
import { startOfDay, addDays } from 'date-fns'
import { Activity, Milestone, TimelineConfig, Tool } from './types'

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

export const useScheduleStore = create<ScheduleStore>((set) => ({
  config: {
    startDate: startOfDay(addDays(new Date(), -1)),  // yesterday — today sits one dayWidth from left
    dayWidth: 48,
    rowHeight: 44,
    rowCount: 14,
  },
  activities: [],
  milestones: [],
  history: [],
  selectedIds: [],
  hoveredId: null,
  activeTool: 'draw',
  drawing: null,

  setConfig: (updates) =>
    set((s) => ({ config: { ...s.config, ...updates } })),

  addActivity: (activity) =>
    set((s) => ({
      history: withHistory(s.activities, s.history),
      activities: [...s.activities, activity],
    })),

  updateActivity: (id, updates) =>
    set((s) => ({
      history: withHistory(s.activities, s.history),
      activities: s.activities.map((a) => (a.id === id ? { ...a, ...updates } : a)),
    })),

  batchUpdateActivities: (updates) =>
    set((s) => {
      const map = new Map(updates.map(u => [u.id, u]))
      return {
        history: withHistory(s.activities, s.history),
        activities: s.activities.map(a => {
          const upd = map.get(a.id)
          return upd ? { ...a, ...upd } : a
        }),
      }
    }),

  removeActivity: (id) =>
    set((s) => ({
      history: withHistory(s.activities, s.history),
      activities: s.activities.filter((a) => a.id !== id),
    })),

  removeActivities: (ids) =>
    set((s) => ({
      history: withHistory(s.activities, s.history),
      activities: s.activities.filter((a) => !ids.includes(a.id)),
      selectedIds: s.selectedIds.filter((id) => !ids.includes(id)),
    })),

  undo: () =>
    set((s) => {
      if (s.history.length === 0) return s
      return {
        activities: s.history[s.history.length - 1],
        history: s.history.slice(0, -1),
        selectedIds: [],
        hoveredId: null,
      }
    }),

  setSelected: (ids) => set({ selectedIds: ids }),
  setHovered: (id) => set({ hoveredId: id }),
  setActiveTool: (tool) => set({ activeTool: tool }),
  setDrawing: (drawing) => set({ drawing }),
}))
