import { useState, useEffect } from 'react'
import Toolbar from './ui/Toolbar'
import Canvas from './canvas/Canvas'
import Sidebar from './ui/Sidebar'
import { useTheme } from './ui/useTheme'
import { useScheduleStore } from './model/store'

export default function App() {
  const { theme, toggle } = useTheme()
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const undo              = useScheduleStore((s) => s.undo)
  const selectedIds       = useScheduleStore((s) => s.selectedIds)
  const setSelected       = useScheduleStore((s) => s.setSelected)
  const removeActivities  = useScheduleStore((s) => s.removeActivities)

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod     = e.metaKey || e.ctrlKey
      const focused = document.activeElement
      const inInput = focused instanceof HTMLElement &&
        (focused.tagName === 'INPUT' || focused.tagName === 'TEXTAREA' || focused.isContentEditable)

      if (mod && e.key === 'z' && !e.shiftKey) {
        e.preventDefault()
        undo()
        return
      }

      if (!inInput && (e.key === 'Delete' || e.key === 'Backspace') && selectedIds.length > 0) {
        e.preventDefault()
        removeActivities(selectedIds)
        return
      }

      if (!inInput && e.key === 'Escape' && selectedIds.length > 0) {
        e.preventDefault()
        setSelected([])
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [undo, selectedIds, setSelected, removeActivities])

  return (
    <div className="flex flex-col h-full bg-canvas">
      <Toolbar theme={theme} onToggleTheme={toggle} />
      <div className="flex flex-1 overflow-hidden">
        <Canvas />
        <Sidebar isOpen={sidebarOpen} onToggle={() => setSidebarOpen((v) => !v)} />
      </div>
    </div>
  )
}
