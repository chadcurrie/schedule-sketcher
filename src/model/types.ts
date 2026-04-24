export type ActivityColor = string   // hex fill, e.g. '#6366f1'

export interface Activity {
  id: string
  label: string
  startDate: Date
  endDate: Date  // inclusive: the last day the bar covers
  row: number
  color: ActivityColor
  groupId?: string
}

export interface Milestone {
  id: string
  label: string
  date: Date
  row: number
  color: ActivityColor
  groupId?: string
}

export interface Group {
  id: string
  label: string
  color: ActivityColor
}

export interface TimelineConfig {
  startDate: Date   // the date at x = 0
  dayWidth: number  // pixels per day (zoom level)
  rowHeight: number // pixels per swim-lane row
  rowCount: number
}

export type Tool = 'select' | 'draw' | 'pan'
