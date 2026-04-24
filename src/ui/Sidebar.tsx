import { useState, useRef, useEffect } from 'react'
import { format } from 'date-fns'
import { differenceInCalendarDays } from 'date-fns'
import { useScheduleStore } from '../model/store'
import { ACTIVITY_COLORS } from '../model/colors'
import { textOnFill } from '../model/colorGen'
import { workDays } from '../model/dateUtils'
import { Activity } from '../model/types'

function ChevronLeft() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="15 18 9 12 15 6" />
    </svg>
  )
}

function ChevronRight() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="9 18 15 12 9 6" />
    </svg>
  )
}

function ActivityRow({ activity }: { activity: Activity }) {
  const { selectedIds, hoveredId, setSelected, setHovered, updateActivity } = useScheduleStore()
  const isSelected = selectedIds.includes(activity.id)
  const isHovered  = hoveredId === activity.id

  const [editing, setEditing] = useState(false)
  const [value,   setValue]   = useState(activity.label)
  const skipCommitRef         = useRef(false)
  const inputRef              = useRef<HTMLInputElement>(null)

  // Keep local value in sync if label changes externally (e.g. canvas rename)
  if (!editing && value !== activity.label) setValue(activity.label)

  // Select all text when entering edit mode
  useEffect(() => {
    if (editing) inputRef.current?.select()
  }, [editing])

  const commit = () => {
    if (skipCommitRef.current) { skipCommitRef.current = false; setEditing(false); return }
    const trimmed = value.trim()
    updateActivity(activity.id, { label: trimmed || activity.label })
    setEditing(false)
  }

  const cancel = () => {
    skipCommitRef.current = true
    setValue(activity.label)
    setEditing(false)
    setSelected([])
  }

  const fill = activity.color.startsWith('#')
    ? activity.color
    : (ACTIVITY_COLORS[activity.color]?.fill ?? '#6366f1')
  const calDays = differenceInCalendarDays(activity.endDate, activity.startDate) + 1
  const bizDays = workDays(activity.startDate, activity.endDate)

  return (
    <div
      onClick={() => setSelected([activity.id])}
      onMouseEnter={() => setHovered(activity.id)}
      onMouseLeave={() => setHovered(null)}
      className={[
        'group flex flex-col px-3 py-2.5 cursor-pointer transition-colors border-b border-rim-faint',
        isSelected ? 'bg-accent-dim' : isHovered ? 'bg-surface-raised' : 'hover:bg-surface-raised',
      ].join(' ')}
    >
      {/* Label row: dot + input, vertically centered */}
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="shrink-0 w-2 h-2 rounded-full" style={{ backgroundColor: fill }} />
        {/* Always rendered — avoids height jump from p↔input DOM swap */}
        <input
          ref={inputRef}
          value={value}
          readOnly={!editing}
          onChange={e => setValue(e.target.value)}
          onBlur={editing ? commit : undefined}
          onKeyDown={e => {
            if (!editing) return
            if (e.key === 'Enter')  { e.preventDefault(); commit() }
            if (e.key === 'Escape') { e.preventDefault(); cancel() }
          }}
          onClick={e => {
            e.stopPropagation()
            setSelected([activity.id])
            if (!editing) setEditing(true)
          }}
          className="min-w-0 flex-1 text-sm font-medium leading-tight text-ink"
          style={{
            padding: 0, border: 'none', borderRadius: 2,
            background: editing ? 'var(--color-accent-dim)' : 'transparent',
            outline: editing ? '1.5px solid var(--color-accent)' : 'none',
            outlineOffset: '-1px',
            cursor: editing ? 'text' : 'inherit',
            caretColor: editing ? undefined : 'transparent',
            overflow: 'hidden',
            textOverflow: editing ? 'clip' : 'ellipsis',
          }}
        />
      </div>
      {/* Date row: indented to align with label text (dot w-2 + gap-2.5 = 18px) */}
      <p className="text-xs text-ink-muted mt-0.5 tabular-nums" style={{ paddingLeft: 18 }}>
        {format(activity.startDate, 'MMM d')}
        {' – '}
        {format(activity.endDate, 'MMM d')}
        <span className="text-ink-faint">
          {' · '}
          {calDays}d · {bizDays} working
        </span>
      </p>
    </div>
  )
}

interface SidebarProps {
  isOpen: boolean
  onToggle: () => void
}

export default function Sidebar({ isOpen, onToggle }: SidebarProps) {
  const { activities } = useScheduleStore()

  const sorted = [...activities].sort(
    (a, b) => a.startDate.getTime() - b.startDate.getTime(),
  )

  if (!isOpen) {
    return (
      <aside className="flex flex-col items-center shrink-0 w-9 border-l border-rim bg-surface">
        <button
          onClick={onToggle}
          title="Show activities"
          className="mt-3 p-1.5 rounded text-ink-faint hover:text-ink hover:bg-surface-raised transition-colors"
        >
          <ChevronLeft />
        </button>
      </aside>
    )
  }

  return (
    <aside className="flex flex-col shrink-0 w-72 border-l border-rim bg-surface overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-2 px-3 h-10 border-b border-rim shrink-0">
        <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted flex-1">
          Activities
        </span>
        {activities.length > 0 && (
          <span className="text-xs tabular-nums bg-surface-raised text-ink-faint px-1.5 py-0.5 rounded-full">
            {activities.length}
          </span>
        )}
        <button
          onClick={onToggle}
          title="Hide activities"
          className="p-1 rounded text-ink-faint hover:text-ink hover:bg-surface-raised transition-colors"
        >
          <ChevronRight />
        </button>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto">
        {sorted.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full gap-1.5 px-6 text-center pb-12">
            <p className="text-xs text-ink-faint leading-relaxed">
              Draw bars on the canvas.
              <br />
              Activities appear here in order.
            </p>
          </div>
        ) : (
          sorted.map((activity) => (
            <ActivityRow key={activity.id} activity={activity} />
          ))
        )}
      </div>
    </aside>
  )
}
