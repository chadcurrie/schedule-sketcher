import { useScheduleStore } from '../model/store'
import { Tool } from '../model/types'
import { Theme } from './useTheme'

const TOOLS: { id: Tool; label: string; shortcut: string }[] = [
  { id: 'select', label: 'Select', shortcut: 'V' },
  { id: 'draw',   label: 'Draw',   shortcut: 'D' },
  { id: 'pan',    label: 'Pan',    shortcut: 'H' },
]

function SunIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="12" cy="12" r="5" />
      <line x1="12" y1="1" x2="12" y2="3" />
      <line x1="12" y1="21" x2="12" y2="23" />
      <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
      <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
      <line x1="1" y1="12" x2="3" y2="12" />
      <line x1="21" y1="12" x2="23" y2="12" />
      <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
      <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
    </svg>
  )
}

function MoonIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  )
}

interface ToolbarProps {
  theme: Theme
  onToggleTheme: () => void
}

export default function Toolbar({ theme, onToggleTheme }: ToolbarProps) {
  const { activeTool, setActiveTool } = useScheduleStore()

  return (
    <div className="flex items-center px-4 shrink-0 h-12 bg-surface border-b border-rim select-none">
      {/* Brand — left-anchored */}
      <span className="text-ink-muted text-xs font-semibold tracking-widest uppercase">
        Schedule Sketcher
      </span>

      {/* Tool switcher — absolutely centered in the bar */}
      <div className="absolute left-1/2 -translate-x-1/2">
        <div className="flex items-center p-0.5 rounded-lg bg-surface-raised border border-rim">
          {TOOLS.map((tool) => (
            <button
              key={tool.id}
              onClick={() => setActiveTool(tool.id)}
              title={`${tool.label} (${tool.shortcut})`}
              className={[
                'flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs font-medium transition-all',
                activeTool === tool.id
                  ? 'bg-surface shadow-sm text-ink border border-rim'
                  : 'text-ink-muted hover:text-ink',
              ].join(' ')}
            >
              {tool.label}
              <kbd className={[
                'text-[10px] font-mono px-1 py-px rounded',
                activeTool === tool.id ? 'bg-surface-raised text-ink-faint' : 'text-ink-faint',
              ].join(' ')}>
                {tool.shortcut}
              </kbd>
            </button>
          ))}
        </div>
      </div>

      {/* Theme toggle — right-anchored */}
      <div className="ml-auto">
        <button
          onClick={onToggleTheme}
          title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs text-ink-muted hover:text-ink hover:bg-surface-raised transition-colors"
        >
          {theme === 'light' ? <MoonIcon /> : <SunIcon />}
          {theme === 'light' ? 'Dark' : 'Light'}
        </button>
      </div>
    </div>
  )
}
