import { useMemo } from 'react'
import { getDay } from 'date-fns'
import { TimelineConfig } from '../model/types'
import { addDays, isWeekend, isToday, format } from '../model/dateUtils'

export const AXIS_HEIGHT = 56
const DOT_SPACING = 24

interface GridProps {
  config: TimelineConfig
  width: number
  height: number
  panX: number
}

export function Grid({ config, width, height, panX }: GridProps) {
  const { startDate, dayWidth, rowHeight, rowCount } = config
  const bodyHeight = rowCount * rowHeight

  // Only render columns in the visible world range.
  // +/- 1 extra day on each side prevents pop-in at edges.
  const firstDay = Math.floor(panX / dayWidth) - 1   // no floor — allow scrolling into past
  const lastDay  = Math.ceil((panX + width) / dayWidth) + 1

  const days = useMemo(
    () =>
      Array.from({ length: lastDay - firstDay }, (_, i) => ({
        date:  addDays(startDate, firstDay + i),
        index: firstDay + i,
      })),
    [startDate, firstDay, lastDay],
  )

  // Viewport-anchored x values in world space.
  // Because this Grid lives inside <g transform="translate(-panX, 0)">,
  // a rect at world x=panX renders at screen x=0 — i.e. flush with the left edge.
  const vx = panX          // world x of viewport left edge
  const vw = width         // viewport width (same in world and screen units)

  return (
    <g>
      {/* ── Viewport-filling background ────────────────────────── */}
      <rect x={vx} y={0} width={vw} height={height} fill="var(--color-canvas)" />

      {/* Dot grid — patternUnits="userSpaceOnUse" tiles from world origin,
          so dots stay grid-aligned regardless of panX */}
      <defs>
        <pattern id="dot-grid" width={DOT_SPACING} height={DOT_SPACING} patternUnits="userSpaceOnUse">
          <circle cx={DOT_SPACING / 2} cy={DOT_SPACING / 2} r={0.75} fill="var(--color-rim)" />
        </pattern>
      </defs>
      <rect x={vx} y={AXIS_HEIGHT} width={vw} height={bodyHeight} fill="url(#dot-grid)" />

      {/* ── Weekend shading (behind row lines) ─────────────────── */}
      {days.map(({ date, index }) => {
        if (!isWeekend(date)) return null
        return <rect key={`w-${index}`} x={index * dayWidth} y={AXIS_HEIGHT} width={dayWidth} height={bodyHeight} fill="var(--color-weekend)" />
      })}

      {/* ── Day separator lines (all non-Monday days) ─────────── */}
      {days.map(({ date, index }) => {
        if (getDay(date) === 1) return null  // week separator handles Monday
        const x = index * dayWidth
        return (
          <line key={`day-${index}`}
            x1={x} y1={AXIS_HEIGHT} x2={x} y2={AXIS_HEIGHT + bodyHeight}
            stroke="var(--color-rim)" strokeWidth={0.75}
          />
        )
      })}

      {/* ── Week separator lines (Mondays) ─────────────────────── */}
      {days.map(({ date, index }) => {
        if (getDay(date) !== 1) return null
        const x = index * dayWidth
        return (
          <line key={`wk-${index}`}
            x1={x} y1={AXIS_HEIGHT} x2={x} y2={AXIS_HEIGHT + bodyHeight}
            stroke="var(--color-rim-strong)" strokeWidth={0.75}
          />
        )
      })}

      {/* ── Row lines — span the visible width ─────────────────── */}
      {Array.from({ length: rowCount + 1 }, (_, i) => (
        <line key={`row-${i}`}
          x1={vx} y1={AXIS_HEIGHT + i * rowHeight}
          x2={vx + vw} y2={AXIS_HEIGHT + i * rowHeight}
          stroke="var(--color-rim-strong)" strokeWidth={1}
        />
      ))}

      {/* ── Today column — rendered after row lines so lines show through ── */}
      {days.map(({ date, index }) => {
        if (!isToday(date)) return null
        return <rect key={`t-${index}`} x={index * dayWidth} y={AXIS_HEIGHT} width={dayWidth} height={bodyHeight} fill="var(--color-today)" style={{ pointerEvents: 'none' }} />
      })}

      {/* ── Axis ───────────────────────────────────────────────── */}
      <rect x={vx} y={0} width={vw} height={AXIS_HEIGHT} fill="var(--color-surface)" />
      <line x1={vx} y1={AXIS_HEIGHT} x2={vx + vw} y2={AXIS_HEIGHT}
        stroke="var(--color-rim)" strokeWidth={1}
      />

      {/* ── Date labels ────────────────────────────────────────── */}
      {days.map(({ date, index }) => {
        const x      = index * dayWidth
        const dayNum = date.getDate()
        const weekend = isWeekend(date)
        const today   = isToday(date)
        const dayColor = today   ? 'var(--color-accent-bright)' :
                         weekend ? 'var(--color-ink-faint)'     :
                                   'var(--color-ink-muted)'

        return (
          <g key={`lbl-${index}`}>
            {dayNum === 1 && (
              <text x={x + 4} y={16}
                fill="var(--color-ink)" fontSize={11} fontWeight={600} fontFamily="inherit"
              >
                {format(date, 'MMM yyyy')}
              </text>
            )}

            {dayWidth >= 28 && (
              <>
                <text
                  x={x + dayWidth / 2} y={31}
                  textAnchor="middle" fontSize={10} fontFamily="inherit"
                  fill={dayColor}
                >
                  {format(date, 'EEE')}
                </text>
                <text
                  x={x + dayWidth / 2} y={46}
                  textAnchor="middle" fontSize={11} fontFamily="inherit"
                  fill={dayColor}
                >
                  {dayNum}
                </text>
              </>
            )}

            {today && (
              <circle cx={x + dayWidth / 2} cy={52} r={2} fill="var(--color-accent)" />
            )}
          </g>
        )
      })}
    </g>
  )
}
