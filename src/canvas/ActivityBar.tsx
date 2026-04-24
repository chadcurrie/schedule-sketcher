import { differenceInCalendarDays } from 'date-fns'
import { Activity, TimelineConfig } from '../model/types'
import { ACTIVITY_COLORS } from '../model/colors'
import { textOnFill } from '../model/colorGen'
import { dateToX, activityWidth, workDays } from '../model/dateUtils'
import { AXIS_HEIGHT } from './Grid'

const BAR_PADDING   = 4
const H_INSET       = 1   // 1px horizontal gap on each side so adjacent bars don't touch
const HANDLE_W      = 8   // resize handle width
const HANDLE_INSET  = 4   // vertical inset from bar edge

interface ActivityBarProps {
  activity: Activity
  config: TimelineConfig
  isSelected: boolean
  isHovered: boolean
  isDragging: boolean                                              // ghost during drag / snap-back
  isEditing: boolean                                              // hides label while input is overlaid
  onClick: (e: React.MouseEvent) => void
  onDoubleClick: (e: React.MouseEvent) => void
  onMoveStart?: (e: React.MouseEvent) => void
  onResizeStart?: (side: 'left' | 'right', e: React.MouseEvent) => void

}

export function ActivityBar({
  activity, config, isSelected, isHovered, isDragging, isEditing,
  onClick, onDoubleClick, onMoveStart, onResizeStart,
}: ActivityBarProps) {
  const { startDate: origin, dayWidth, rowHeight } = config
  const x = dateToX(activity.startDate, origin, dayWidth)
  const w = activityWidth(activity.startDate, activity.endDate, dayWidth)
  const y = AXIS_HEIGHT + activity.row * rowHeight
  const bh = rowHeight - BAR_PADDING * 2   // bar height

  // Visual bar is inset by H_INSET on each side so adjacent bars have a gap
  const barX = x + H_INSET
  const barW = Math.max(w - H_INSET * 2, 0)

  // Support both generated hex colors and legacy named palette entries
  const fill = activity.color.startsWith('#')
    ? activity.color
    : (ACTIVITY_COLORS[activity.color]?.fill ?? '#6366f1')
  const text = activity.color.startsWith('#')
    ? textOnFill(activity.color)
    : (ACTIVITY_COLORS[activity.color]?.text ?? '#ffffff')
  const calDays = differenceInCalendarDays(activity.endDate, activity.startDate) + 1
  const bizDays = workDays(activity.startDate, activity.endDate)

  const showHandles = isSelected && !isDragging && !!onResizeStart

  return (
    <g
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onMouseDown={onMoveStart ? (e) => { e.stopPropagation(); onMoveStart(e) } : undefined}
    >
      {/* ── Bar body ───────────────────────────────────────── */}
      <rect
        x={barX}
        y={y + BAR_PADDING}
        width={barW}
        height={bh}
        rx={4}
        fill={fill}
        title={activity.label}
        opacity={isDragging ? 0.2 : (isSelected || isHovered) ? 1 : 0.82}
        style={{ filter: isHovered && !isSelected ? 'brightness(1.15)' : undefined }}
      />

      {/* ── Selection ring — solid, high-contrast ──────────── */}
      {isSelected && !isDragging && (
        <rect
          x={barX - 2}
          y={y + BAR_PADDING - 2}
          width={barW + 4}
          height={bh + 4}
          rx={6}
          fill="none"
          strokeWidth={2}
          style={{ stroke: 'var(--color-ink)', pointerEvents: 'none' }}
        />
      )}

      {/* ── Label ──────────────────────────────────────────── */}
      {w > 32 && !isDragging && !isEditing && (
        <foreignObject
          x={barX + 8}
          y={y + BAR_PADDING}
          width={Math.max(barW - 16, 0)}
          height={bh}
          style={{ pointerEvents: 'none', overflow: 'hidden' }}
        >
          <div
            style={{
              height: '100%',
              lineHeight: `${bh}px`,
              fontSize: 12,
              fontWeight: 500,
              color: text,
              overflow: 'hidden',
              whiteSpace: 'nowrap',
              textOverflow: 'ellipsis',
            }}
          >
            {w > 120 ? `${activity.label} · ${calDays}d` : activity.label}
          </div>
        </foreignObject>
      )}

      {/* ── Resize handles — centered on selection ring edges ── */}
      {showHandles && (
        <>
          <rect
            x={barX - 2 - HANDLE_W / 2}
            y={y + BAR_PADDING + HANDLE_INSET}
            width={HANDLE_W}
            height={bh - HANDLE_INSET * 2}
            rx={3}
            style={{
              fill: 'var(--color-surface)',
              stroke: 'var(--color-ink)',
              strokeWidth: 1.5,
            }}
            onMouseDown={(e) => { e.stopPropagation(); onResizeStart('left', e) }}
          />
          <rect
            x={barX + barW + 2 - HANDLE_W / 2}
            y={y + BAR_PADDING + HANDLE_INSET}
            width={HANDLE_W}
            height={bh - HANDLE_INSET * 2}
            rx={3}
            style={{
              fill: 'var(--color-surface)',
              stroke: 'var(--color-ink)',
              strokeWidth: 1.5,
            }}
            onMouseDown={(e) => { e.stopPropagation(); onResizeStart('right', e) }}
          />
        </>
      )}
    </g>
  )
}
