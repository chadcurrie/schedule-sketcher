import { useRef, useEffect, useState, useCallback } from 'react'
import { addDays } from 'date-fns'
import { Grid, AXIS_HEIGHT } from './Grid'
import { ActivityBar } from './ActivityBar'
import { useScheduleStore } from '../model/store'
import { xToDate, dateToX, activityWidth } from '../model/dateUtils'
import { Activity } from '../model/types'
import { ACTIVITY_COLORS } from '../model/colors'
import { nextActivityColor } from '../model/colorGen'

// ─── Types ────────────────────────────────────────────────────────────────────

interface DrawState {
  startX: number
  currentX: number
  row: number
}

interface RejectedBar {
  x: number; width: number; row: number
}

interface ActiveDrag {
  type: 'move' | 'resize-left' | 'resize-right'
  allIds: string[]
  initialActivities: Activity[]
  startWorldX: number   // snapped day-boundary world X at drag start
  startRow: number      // row of the primary dragged activity
}

interface DragPreview {
  originalId: string
  startDate: Date
  endDate: Date
  row: number
}

interface SnapBackInfo {
  key: number
  activity: Activity
  fromDeltaX: number   // pixel offset preview was at relative to original X
  fromDeltaY: number   // pixel offset preview was at relative to original Y
}

interface MarqueeState {
  startX: number; startY: number; currentX: number; currentY: number
}

// ─── Pure helpers ─────────────────────────────────────────────────────────────

const BAR_PADDING = 4

function hasOverlap(
  startDate: Date, endDate: Date, row: number,
  activities: Activity[], excludeIds: string[] = [],
): boolean {
  return activities.some(
    a =>
      !excludeIds.includes(a.id) &&
      a.row === row &&
      startDate.getTime() <= a.endDate.getTime() &&
      endDate.getTime() >= a.startDate.getTime(),
  )
}

function edgeVelocity(mouseX: number, viewWidth: number): number {
  const SLOW = 80, FAST = 20, MAX = 14
  if (mouseX < FAST)             return -MAX
  if (mouseX < SLOW)             return -MAX * (SLOW - mouseX) / (SLOW - FAST)
  if (mouseX > viewWidth - FAST) return  MAX
  if (mouseX > viewWidth - SLOW) return  MAX * (mouseX - (viewWidth - SLOW)) / (SLOW - FAST)
  return 0
}

function computeDragPreviews(
  drag: ActiveDrag,
  worldX: number,
  screenY: number,
  dayWidth: number,
  rowHeight: number,
  rowCount: number,
  originDate: Date,
): DragPreview[] {
  const snapped = Math.round(worldX / dayWidth) * dayWidth

  if (drag.type === 'move') {
    const deltaDays = Math.round((snapped - drag.startWorldX) / dayWidth)
    const targetRow = Math.max(0, Math.min(
      Math.floor((screenY - AXIS_HEIGHT) / rowHeight), rowCount - 1,
    ))
    const deltaRows = targetRow - drag.startRow
    return drag.initialActivities.map(a => ({
      originalId: a.id,
      startDate:  addDays(a.startDate, deltaDays),
      endDate:    addDays(a.endDate,   deltaDays),
      row: Math.max(0, Math.min(a.row + deltaRows, rowCount - 1)),
    }))
  }

  const a = drag.initialActivities[0]
  if (drag.type === 'resize-left') {
    const newStart = xToDate(snapped, originDate, dayWidth)
    return [{
      originalId: a.id,
      startDate: newStart <= a.endDate ? newStart : a.endDate,
      endDate: a.endDate,
      row: a.row,
    }]
  }
  // resize-right
  const newEnd = xToDate(snapped - dayWidth, originDate, dayWidth)
  return [{
    originalId: a.id,
    startDate: a.startDate,
    endDate: newEnd >= a.startDate ? newEnd : a.startDate,
    row: a.row,
  }]
}

// ─── SnapBackBar ──────────────────────────────────────────────────────────────
// Renders at the ORIGINAL position; WAAPI-animates from the rejected delta back to 0.

function SnapBackBar({ info, originDate, dayWidth, rowHeight, onDone }: {
  info: SnapBackInfo
  originDate: Date
  dayWidth: number
  rowHeight: number
  onDone: (key: number) => void
}) {
  const ref     = useRef<SVGRectElement>(null)
  const doneRef = useRef(onDone)
  doneRef.current = onDone

  const x  = dateToX(info.activity.startDate, originDate, dayWidth)
  const w  = activityWidth(info.activity.startDate, info.activity.endDate, dayWidth)
  const y  = AXIS_HEIGHT + info.activity.row * rowHeight + BAR_PADDING
  const bh = rowHeight - BAR_PADDING * 2
  const fill = info.activity.color.startsWith('#')
    ? info.activity.color
    : (ACTIVITY_COLORS[info.activity.color]?.fill ?? '#6366f1')

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ox = -info.fromDeltaX * 0.14   // first overshoot  (~14% past origin, opposite dir)
    const oy = -info.fromDeltaY * 0.14
    const bx =  info.fromDeltaX * 0.04   // counter-bounce   (~4%, back toward drag dir)
    const by =  info.fromDeltaY * 0.04
    const anim = el.animate(
      [
        { offset: 0,    transform: `translate(${info.fromDeltaX}px, ${info.fromDeltaY}px)`, opacity: '0.8', easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
        { offset: 0.54, transform: `translate(${ox}px, ${oy}px)`,                           opacity: '1',   easing: 'ease-in-out' },
        { offset: 0.76, transform: `translate(${bx}px, ${by}px)`,                                           easing: 'ease-out'   },
        { offset: 1,    transform: 'translate(0px, 0px)' },
      ],
      { duration: 440, fill: 'forwards' },
    )
    anim.onfinish = () => doneRef.current(info.key)
    return () => anim.cancel()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <rect ref={ref} x={x} y={y} width={w} height={bh} rx={4} fill={fill}
      style={{ pointerEvents: 'none' }} />
  )
}

// ─── Canvas ───────────────────────────────────────────────────────────────────

export default function Canvas() {
  const containerRef = useRef<HTMLDivElement>(null)
  const svgRef       = useRef<SVGSVGElement>(null)
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 })
  const [drawState,  setDrawState]  = useState<DrawState | null>(null)
  const [panX,       setPanX]       = useState(0)

  const [isDrawing,   setIsDrawing]   = useState(false)
  const [rejectedBar, setRejectedBar] = useState<RejectedBar | null>(null)

  // Drag state
  const [activeDrag,   setActiveDrag]   = useState<ActiveDrag | null>(null)
  const [isDragActive, setIsDragActive] = useState(false)
  const [dragWorldX,   setDragWorldX]   = useState(0)
  const [dragScreenY,  setDragScreenY]  = useState(0)
  const [snapBacks,    setSnapBacks]    = useState<SnapBackInfo[]>([])

  // Label editing state
  const [editingId,    setEditingId]    = useState<string | null>(null)
  const [editingValue, setEditingValue] = useState('')
  const editingIdRef        = useRef<string | null>(null)
  const editingValueRef     = useRef('')
  const skipNextCommitRef   = useRef(false)
  const commitEditRef       = useRef<() => void>(() => {})

  // Marquee selection state
  const [marquee,         setMarquee]         = useState<MarqueeState | null>(null)
  const [isMarqueeActive, setIsMarqueeActive] = useState(false)
  const marqueeRef        = useRef<MarqueeState | null>(null)
  const skipNextClickRef  = useRef(false)

  // Pan state
  const panStartRef = useRef<{ mouseX: number; panXAtStart: number } | null>(null)
  const [isPanning, setIsPanning] = useState(false)

  // ── Core refs ───────────────────────────────────────────────────────────────
  const panXRef    = useRef(0)
  const mouseXRef  = useRef(0)
  const drawingRef = useRef(false)
  const rafRef     = useRef<number | null>(null)
  const onFrame    = useRef<() => void>(() => {})

  // Draw-commit refs
  const startXRef   = useRef(0)
  const currentXRef = useRef(0)
  const drawRowRef  = useRef(0)

  // Drag refs — always-current values usable inside global listeners
  const pendingDragRef        = useRef<ActiveDrag | null>(null) // committed → state after threshold
  const activeDragRef         = useRef<ActiveDrag | null>(null) // mirrors activeDrag state
  const draggingRef           = useRef(false)
  const hasDragThresholdRef   = useRef(false) // true once mouse moved > THRESHOLD px
  const dragOccurredRef       = useRef(false) // true if actual drag happened; suppresses click
  const dragStartScreenXRef   = useRef(0)
  const dragStartScreenYRef   = useRef(0)
  const dragScreenXRef        = useRef(0)
  const dragScreenYRef        = useRef(0)
  const dragWorldXRef         = useRef(0)
  const snapBackKeyRef        = useRef(0)
  const effectiveRowCountRef  = useRef(0)
  const dimensionsRef         = useRef(dimensions)

  const {
    config, activities, activeTool, selectedIds, hoveredId,
    addActivity, updateActivity, batchUpdateActivities, setSelected,
  } = useScheduleStore()
  const { dayWidth, rowHeight } = config

  const activitiesRef = useRef(activities)
  activitiesRef.current  = activities
  activeDragRef.current  = activeDrag
  panXRef.current        = panX
  dimensionsRef.current  = dimensions
  editingIdRef.current    = editingId
  editingValueRef.current = editingValue

  const MIN_ROWS = 14, BUFFER = 4
  const maxUsedRow      = activities.reduce((max, a) => Math.max(max, a.row), -1)
  const rowCount        = Math.max(MIN_ROWS, maxUsedRow + BUFFER + 1)
  const effectiveConfig = { ...config, rowCount }
  effectiveRowCountRef.current = rowCount

  // Dynamic left-scroll limit: one day before the earliest activity start, never past world origin
  const minPanX = activities.length === 0 ? 0 : Math.min(
    0,
    activities.reduce((min, a) => Math.min(min, dateToX(a.startDate, config.startDate, dayWidth)), Infinity) - dayWidth,
  )
  const minPanXRef = useRef(0)
  minPanXRef.current = minPanX

  // ── RAF frame handler ────────────────────────────────────────────────────────
  // Rebuilt every render so it captures fresh dayWidth / dimensions.
  onFrame.current = () => {
    const v = edgeVelocity(mouseXRef.current, dimensionsRef.current.width)
    if (v === 0) return
    const newPanX = Math.max(minPanXRef.current, panXRef.current + v)
    panXRef.current = newPanX
    setPanX(newPanX)

    if (drawingRef.current) {
      const snapped = Math.round((mouseXRef.current + newPanX) / dayWidth) * dayWidth
      currentXRef.current = snapped
      setDrawState(ds => ds ? { ...ds, currentX: snapped } : null)
    }

    if (draggingRef.current && hasDragThresholdRef.current) {
      const newWorldX = dragScreenXRef.current + newPanX
      dragWorldXRef.current = newWorldX
      setDragWorldX(newWorldX)
    }
  }

  // Stable RAF loop — delegates to onFrame.current each tick.
  const stepRef = useRef<(() => void) | undefined>(undefined)
  if (!stepRef.current) {
    stepRef.current = () => {
      if (!drawingRef.current && !draggingRef.current) { rafRef.current = null; return }
      onFrame.current()
      rafRef.current = requestAnimationFrame(stepRef.current!)
    }
  }

  useEffect(() => () => { if (rafRef.current) cancelAnimationFrame(rafRef.current) }, [])

  // ── Container resize ─────────────────────────────────────────────────────────
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const ro = new ResizeObserver(entries => {
      const { width, height } = entries[0].contentRect
      setDimensions({ width, height })
    })
    ro.observe(el)
    setDimensions({ width: el.clientWidth, height: el.clientHeight })
    return () => ro.disconnect()
  }, [])

  // ── Wheel → pan ──────────────────────────────────────────────────────────────
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
      setPanX(prev => {
        const next = Math.max(minPanXRef.current, prev + delta)
        panXRef.current = next
        return next
      })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  // ── Global draw listeners ─────────────────────────────────────────────────────
  useEffect(() => {
    if (!isDrawing) return
    const dayW       = dayWidth
    const originDate = config.startDate

    const onMove = (e: MouseEvent) => {
      if (!svgRef.current) return
      const rect    = svgRef.current.getBoundingClientRect()
      const screenX = e.clientX - rect.left
      mouseXRef.current   = Math.max(0, Math.min(screenX, dimensionsRef.current.width))
      const snapped       = Math.round((screenX + panXRef.current) / dayW) * dayW
      currentXRef.current = snapped
      setDrawState(prev => prev ? { ...prev, currentX: snapped } : null)
    }

    const onUp = () => {
      drawingRef.current = false
      setIsDrawing(false)
      const x1 = Math.min(startXRef.current, currentXRef.current)
      const x2 = Math.max(startXRef.current + dayW, currentXRef.current)
      const start = xToDate(x1,        originDate, dayW)
      const end   = xToDate(x2 - dayW, originDate, dayW)
      setDrawState(null)
      if (hasOverlap(start, end, drawRowRef.current, activitiesRef.current)) {
        setRejectedBar({ x: x1, width: x2 - x1, row: drawRowRef.current })
        return
      }
      const id = crypto.randomUUID()
      addActivity({ id, label: 'Activity', startDate: start, endDate: end, row: drawRowRef.current, color: nextActivityColor() })
      setSelected([id])
      setEditingId(id)
      setEditingValue('Activity')
    }

    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup',   onUp)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup',   onUp)
    }
  }, [isDrawing, dayWidth, config.startDate, addActivity, setSelected])

  // ── Global drag listeners ─────────────────────────────────────────────────────
  useEffect(() => {
    if (!isDragActive) return
    const dayW       = dayWidth
    const originDate = config.startDate
    const THRESHOLD  = 4  // px before drag is committed

    const onMove = (e: MouseEvent) => {
      if (!svgRef.current) return
      const rect    = svgRef.current.getBoundingClientRect()
      const screenX = e.clientX - rect.left
      const screenY = e.clientY - rect.top
      mouseXRef.current      = Math.max(0, Math.min(screenX, dimensionsRef.current.width))
      dragScreenXRef.current = screenX
      dragScreenYRef.current = screenY

      // Commit pending drag once the mouse moves enough
      if (!hasDragThresholdRef.current) {
        const dx = screenX - dragStartScreenXRef.current
        const dy = screenY - dragStartScreenYRef.current
        if (Math.sqrt(dx * dx + dy * dy) < THRESHOLD) return
        hasDragThresholdRef.current = true
        dragOccurredRef.current     = true
        setActiveDrag(pendingDragRef.current!)
      }

      const worldX = screenX + panXRef.current
      dragWorldXRef.current = worldX
      setDragWorldX(worldX)
      setDragScreenY(screenY)
    }

    const onUp = () => {
      draggingRef.current = false
      setIsDragActive(false)

      const drag = pendingDragRef.current
      if (!drag || !hasDragThresholdRef.current) {
        // Mouse never moved enough — treat as click, not drag
        setActiveDrag(null)
        return
      }

      const previews = computeDragPreviews(
        drag,
        dragWorldXRef.current,
        dragScreenYRef.current,
        dayW,
        rowHeight,
        effectiveRowCountRef.current,
        originDate,
      )

      const allActs    = activitiesRef.current
      const hasConflict = previews.some(p =>
        hasOverlap(p.startDate, p.endDate, p.row, allActs, drag.allIds)
      )

      if (hasConflict) {
        const newSnapBacks: SnapBackInfo[] = previews.map(p => {
          const orig = drag.initialActivities.find(a => a.id === p.originalId)!
          return {
            key:        ++snapBackKeyRef.current,
            activity:   orig,
            fromDeltaX: dateToX(p.startDate, originDate, dayW) - dateToX(orig.startDate, originDate, dayW),
            fromDeltaY: (p.row - orig.row) * rowHeight,
          }
        })
        setSnapBacks(sb => [...sb, ...newSnapBacks])
      } else {
        batchUpdateActivities(previews.map(p => ({
          id: p.originalId, startDate: p.startDate, endDate: p.endDate, row: p.row,
        })))
      }

      setActiveDrag(null)
    }

    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup',   onUp)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup',   onUp)
    }
  }, [isDragActive, dayWidth, config.startDate, rowHeight, batchUpdateActivities])

  // ── Marquee selection listeners ───────────────────────────────────────────────
  useEffect(() => {
    if (!isMarqueeActive) return
    const dayW       = dayWidth
    const originDate = config.startDate

    const onMove = (e: MouseEvent) => {
      if (!svgRef.current) return
      const rect = svgRef.current.getBoundingClientRect()
      const next = { ...marqueeRef.current!, currentX: e.clientX - rect.left, currentY: e.clientY - rect.top }
      marqueeRef.current = next
      setMarquee(next)
    }

    const onUp = () => {
      setIsMarqueeActive(false)
      const m = marqueeRef.current
      setMarquee(null)
      marqueeRef.current = null
      if (!m) return

      const dx = Math.abs(m.currentX - m.startX)
      const dy = Math.abs(m.currentY - m.startY)
      if (dx < 4 && dy < 4) return   // treat as click — SVG onClick will deselect

      // Real marquee — select all activities whose bars intersect the drawn rect
      skipNextClickRef.current = true
      const worldX1 = Math.min(m.startX, m.currentX) + panXRef.current
      const worldX2 = Math.max(m.startX, m.currentX) + panXRef.current
      const y1      = Math.min(m.startY, m.currentY)
      const y2      = Math.max(m.startY, m.currentY)
      const matched = activitiesRef.current.filter(a => {
        const ax1 = dateToX(a.startDate, originDate, dayW)
        const ax2 = ax1 + activityWidth(a.startDate, a.endDate, dayW)
        const ay1 = AXIS_HEIGHT + a.row * rowHeight
        const ay2 = ay1 + rowHeight
        return ax1 < worldX2 && ax2 > worldX1 && ay1 < y2 && ay2 > y1
      })
      setSelected(matched.map(a => a.id))
    }

    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup',   onUp)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup',   onUp)
    }
  }, [isMarqueeActive, dayWidth, config.startDate, rowHeight, setSelected])

  // ── SVG coord helper ─────────────────────────────────────────────────────────
  const getSVGCoords = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    const rect = svgRef.current!.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }, [])

  // ── Drag/resize start handlers ────────────────────────────────────────────────
  const handleMoveStart = useCallback((activity: Activity, e: React.MouseEvent) => {
    if (editingIdRef.current) commitEditRef.current()
    const rect    = svgRef.current!.getBoundingClientRect()
    const screenX = e.clientX - rect.left
    const screenY = e.clientY - rect.top
    const worldX  = Math.round((screenX + panXRef.current) / dayWidth) * dayWidth

    // If this activity is already selected, drag all selected; otherwise drag only it.
    const allIds            = selectedIds.includes(activity.id) ? selectedIds : [activity.id]
    const initialActivities = activitiesRef.current.filter(a => allIds.includes(a.id))

    const drag: ActiveDrag = {
      type: 'move', allIds, initialActivities, startWorldX: worldX, startRow: activity.row,
    }

    pendingDragRef.current        = drag
    hasDragThresholdRef.current   = false
    dragOccurredRef.current       = false
    draggingRef.current           = true
    dragStartScreenXRef.current   = screenX
    dragStartScreenYRef.current   = screenY
    dragScreenXRef.current        = screenX
    dragScreenYRef.current        = screenY
    dragWorldXRef.current         = worldX
    mouseXRef.current             = Math.max(0, Math.min(screenX, dimensionsRef.current.width))

    setIsDragActive(true)
    if (rafRef.current === null) rafRef.current = requestAnimationFrame(stepRef.current!)
    e.preventDefault()
  }, [selectedIds, dayWidth])

  const handleResizeStart = useCallback((activity: Activity, side: 'left' | 'right', e: React.MouseEvent) => {
    const rect    = svgRef.current!.getBoundingClientRect()
    const screenX = e.clientX - rect.left
    const screenY = e.clientY - rect.top
    const worldX  = Math.round((screenX + panXRef.current) / dayWidth) * dayWidth

    const drag: ActiveDrag = {
      type: side === 'left' ? 'resize-left' : 'resize-right',
      allIds: [activity.id],
      initialActivities: [activity],
      startWorldX: worldX,
      startRow: activity.row,
    }

    pendingDragRef.current        = drag
    hasDragThresholdRef.current   = false
    dragOccurredRef.current       = false
    draggingRef.current           = true
    dragStartScreenXRef.current   = screenX
    dragStartScreenYRef.current   = screenY
    dragScreenXRef.current        = screenX
    dragScreenYRef.current        = screenY
    dragWorldXRef.current         = worldX
    mouseXRef.current             = Math.max(0, Math.min(screenX, dimensionsRef.current.width))

    setIsDragActive(true)
    if (rafRef.current === null) rafRef.current = requestAnimationFrame(stepRef.current!)
    e.preventDefault()
  }, [dayWidth])

  // ── Canvas mouse handlers ─────────────────────────────────────────────────────
  const handleMouseDown = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      // If a label is being edited, commit it first, then let the draw proceed.
      if (editingIdRef.current) {
        commitEditRef.current()
      }

      const { x, y } = getSVGCoords(e)

      if (activeTool === 'pan') {
        panStartRef.current = { mouseX: x, panXAtStart: panXRef.current }
        setIsPanning(true)
        e.preventDefault()
        return
      }

      if (activeTool === 'select') {
        if (y < AXIS_HEIGHT) return
        const start: MarqueeState = { startX: x, startY: y, currentX: x, currentY: y }
        marqueeRef.current = start
        setMarquee(start)
        setIsMarqueeActive(true)
        e.preventDefault()
        return
      }

      if (activeTool !== 'draw') return
      if (y < AXIS_HEIGHT) return
      const row = Math.floor((y - AXIS_HEIGHT) / rowHeight)
      if (row < 0 || row >= rowCount) return

      const worldX  = x + panXRef.current
      const snapped = Math.floor(worldX / dayWidth) * dayWidth

      mouseXRef.current   = x
      startXRef.current   = snapped
      currentXRef.current = snapped
      drawRowRef.current  = row
      drawingRef.current  = true

      setDrawState({ startX: snapped, currentX: snapped, row })
      setSelected([])
      setIsDrawing(true)
      if (rafRef.current === null) rafRef.current = requestAnimationFrame(stepRef.current!)
      e.preventDefault()
    },
    [activeTool, rowHeight, rowCount, dayWidth, getSVGCoords, setSelected],
  )

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      if (activeTool === 'pan' && panStartRef.current) {
        const { x } = getSVGCoords(e)
        const newPanX = Math.max(minPanXRef.current, panStartRef.current.panXAtStart - (x - panStartRef.current.mouseX))
        panXRef.current = newPanX
        setPanX(newPanX)
      }
    },
    [activeTool, getSVGCoords],
  )

  const handleMouseUp = useCallback(() => {
    if (activeTool === 'pan') { panStartRef.current = null; setIsPanning(false) }
  }, [activeTool])

  // ── Activity click (multi-select support) ─────────────────────────────────────
  const handleActivityClick = useCallback((activity: Activity, e: React.MouseEvent) => {
    e.stopPropagation()
    if (dragOccurredRef.current) return  // real drag just finished — skip

    if (e.shiftKey || e.metaKey || e.ctrlKey) {
      if (selectedIds.includes(activity.id)) {
        setSelected(selectedIds.filter(id => id !== activity.id))
      } else {
        setSelected([...selectedIds, activity.id])
      }
    } else {
      setSelected([activity.id])
    }
  }, [selectedIds, setSelected])

  // ── Label editing ─────────────────────────────────────────────────────────────
  const handleDoubleClick = useCallback((activity: Activity, e: React.MouseEvent) => {
    e.stopPropagation()
    setSelected([activity.id])
    setEditingId(activity.id)
    setEditingValue(activity.label)
  }, [setSelected])

  const commitEdit = useCallback(() => {
    if (!editingId) return
    if (skipNextCommitRef.current) { skipNextCommitRef.current = false; setEditingId(null); return }
    const trimmed  = editingValue.trim()
    const original = activitiesRef.current.find(a => a.id === editingId)?.label ?? 'Activity'
    updateActivity(editingId, { label: trimmed || original })
    setEditingId(null)
  }, [editingId, editingValue, updateActivity])

  const cancelEdit = useCallback(() => {
    skipNextCommitRef.current = true
    setEditingId(null)
  }, [])

  // ── Draw preview ──────────────────────────────────────────────────────────────
  const previewX = drawState ? Math.min(drawState.startX, drawState.currentX) : 0
  const previewW = drawState ? Math.max(drawState.startX + dayWidth, drawState.currentX) - previewX : 0
  const previewY = drawState ? AXIS_HEIGHT + drawState.row * rowHeight : 0

  // ── Editing geometry (for the floating input overlay) ────────────────────────
  const editingActivity = editingId ? activities.find(a => a.id === editingId) ?? null : null
  commitEditRef.current = commitEdit   // always-current ref for use inside event handlers

  // ── Drag previews ─────────────────────────────────────────────────────────────
  const dragPreviews: DragPreview[] = activeDrag
    ? computeDragPreviews(activeDrag, dragWorldX, dragScreenY, dayWidth, rowHeight, rowCount, config.startDate)
    : []

  return (
    <div ref={containerRef} className="flex-1 relative overflow-hidden bg-canvas">
      <svg
        ref={svgRef}
        width={dimensions.width}
        height={dimensions.height}
        style={{ display: 'block', cursor: activeTool === 'pan' ? (isPanning ? 'grabbing' : 'grab') : 'default' }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => {
          if (activeTool === 'pan') { panStartRef.current = null; setIsPanning(false) }
        }}
        onClick={() => {
          if (skipNextClickRef.current) { skipNextClickRef.current = false; return }
          if (activeTool === 'select') setSelected([])
        }}
      >
        <g transform={`translate(${-panX}, 0)`}>
          <Grid config={effectiveConfig} width={dimensions.width} height={dimensions.height} panX={panX} />

          {/* Activity bars — selected activity renders last so it paints on top */}
          {[...activities]
            .sort((a, b) => (selectedIds.includes(a.id) ? 1 : 0) - (selectedIds.includes(b.id) ? 1 : 0))
            .map(activity => (
            <ActivityBar
              key={activity.id}
              activity={activity}
              config={effectiveConfig}
              isSelected={selectedIds.includes(activity.id)}
              isHovered={hoveredId === activity.id}
              isDragging={!!activeDrag?.allIds.includes(activity.id)}
              isEditing={editingId === activity.id}
              onClick={activeTool === 'pan' ? () => {} : e => handleActivityClick(activity, e)}
              onDoubleClick={activeTool === 'pan' ? () => {} : e => handleDoubleClick(activity, e)}
              onMoveStart={activeTool !== 'pan' ? (e) => handleMoveStart(activity, e) : undefined}
              onResizeStart={activeTool !== 'pan' && selectedIds.length === 1 && selectedIds.includes(activity.id)
                ? (side, e) => handleResizeStart(activity, side, e)
                : undefined}
            />
          ))}

          {/* Drag preview bars */}
          {activeDrag && dragPreviews.map(p => {
            const px = dateToX(p.startDate, config.startDate, dayWidth)
            const pw = activityWidth(p.startDate, p.endDate, dayWidth)
            const py = AXIS_HEIGHT + p.row * rowHeight
            const isSelected = selectedIds.includes(p.originalId)
            return (
              <g key={p.originalId} style={{ pointerEvents: 'none' }}>
                <rect
                  x={px} y={py + BAR_PADDING}
                  width={pw} height={rowHeight - BAR_PADDING * 2}
                  rx={4} fill="#71717a" opacity={0.92}
                />
                {isSelected && (
                  <rect
                    x={px - 2} y={py + BAR_PADDING - 2}
                    width={pw + 4} height={rowHeight - BAR_PADDING * 2 + 4}
                    rx={6} fill="none" strokeWidth={2} style={{ stroke: 'var(--color-ink)' }}
                  />
                )}
              </g>
            )
          })}

          {/* Live draw preview */}
          {drawState && (
            <rect
              x={previewX} y={previewY + BAR_PADDING}
              width={previewW} height={rowHeight - BAR_PADDING * 2}
              rx={4} fill="#71717a" opacity={0.45}
              style={{ pointerEvents: 'none' }}
            />
          )}

          {/* Conflict rejection — shakes then dissolves */}
          {rejectedBar && (
            <rect
              x={rejectedBar.x}
              y={AXIS_HEIGHT + rejectedBar.row * rowHeight + BAR_PADDING}
              width={rejectedBar.width}
              height={rowHeight - BAR_PADDING * 2}
              rx={4} fill="var(--color-accent)"
              style={{ animation: 'shake-dissolve 520ms ease-out forwards', pointerEvents: 'none' }}
              onAnimationEnd={() => setRejectedBar(null)}
            />
          )}

          {/* Snap-back animations */}
          {snapBacks.map(info => (
            <SnapBackBar
              key={info.key}
              info={info}
              originDate={config.startDate}
              dayWidth={dayWidth}
              rowHeight={rowHeight}
              onDone={(key) => setSnapBacks(sb => sb.filter(s => s.key !== key))}
            />
          ))}
        </g>

        {/* Marquee selection rect — screen-space, outside the pan transform */}
        {marquee && (Math.abs(marquee.currentX - marquee.startX) + Math.abs(marquee.currentY - marquee.startY)) > 4 && (
          <rect
            x={Math.min(marquee.startX, marquee.currentX)}
            y={Math.min(marquee.startY, marquee.currentY)}
            width={Math.abs(marquee.currentX - marquee.startX)}
            height={Math.abs(marquee.currentY - marquee.startY)}
            fill="var(--color-accent)" fillOpacity={0.08}
            stroke="var(--color-ink)" strokeWidth={1.5} strokeDasharray="4 3" opacity={0.7}
            style={{ pointerEvents: 'none' }}
          />
        )}
      </svg>

      {/* Floating label editor — absolutely positioned over the bar */}
      {editingActivity && (() => {
        const a    = editingActivity
        const wx   = dateToX(a.startDate, config.startDate, dayWidth) - panX
        const wy   = AXIS_HEIGHT + a.row * rowHeight + BAR_PADDING
        const w    = activityWidth(a.startDate, a.endDate, dayWidth)
        const bh   = rowHeight - BAR_PADDING * 2
        const { text } = ACTIVITY_COLORS[a.color] ?? ACTIVITY_COLORS.indigo
        return (
          <input
            key={editingId}
            autoFocus
            value={editingValue}
            onChange={e => setEditingValue(e.target.value)}
            onFocus={e => e.target.select()}
            onBlur={commitEdit}
            onKeyDown={e => {
              if (e.key === 'Enter')  { e.preventDefault(); commitEdit() }
              if (e.key === 'Escape') { e.preventDefault(); cancelEdit() }
            }}
            style={{
              position:      'absolute',
              left:          wx + 8,
              top:           wy,
              width:         Math.max(w - 16, 40),
              height:        bh,
              fontSize:      12,
              fontWeight:    500,
              fontFamily:    'inherit',
              color:         text,
              background:    'transparent',
              border:        'none',
              outline:       'none',
              padding:       0,
              lineHeight:    `${bh}px`,
              pointerEvents: 'none',
            }}
          />
        )
      })()}
    </div>
  )
}
