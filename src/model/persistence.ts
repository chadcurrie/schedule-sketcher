import { startOfDay, addDays } from 'date-fns'
import { Activity, TimelineConfig } from './types'

// ── Schema versioning ─────────────────────────────────────────────────────────
//
// Bump SCHEMA_VERSION whenever the persisted shape changes in a breaking way.
// Add a branch in `migrate()` for each old version so existing saves can be
// upgraded rather than discarded.

const STORAGE_KEY   = 'schedule-sketcher'
const SCHEMA_VERSION = 1

// ── Serialised types (dates as ISO strings) ───────────────────────────────────

interface StoredActivity {
  id:        string
  label:     string
  startDate: string   // ISO 8601
  endDate:   string   // ISO 8601
  row:       number
  color:     string
  groupId?:  string
}

interface PersistedData {
  schemaVersion: number
  isDirty:       boolean
  activities:    StoredActivity[]
}

// ── Migration ─────────────────────────────────────────────────────────────────
//
// Add cases here when SCHEMA_VERSION is bumped.
// Return `null` to discard saves that can't be upgraded.

function migrate(_data: unknown, _fromVersion: number): PersistedData | null {
  // No migrations yet — add them as:
  //   if (fromVersion === 1) { ... return upgraded data as version 2 ... }
  return null
}

// ── Public API ────────────────────────────────────────────────────────────────

export function saveToStorage(isDirty: boolean, activities: Activity[]): void {
  const data: PersistedData = {
    schemaVersion: SCHEMA_VERSION,
    isDirty,
    activities: activities.map(a => ({
      ...a,
      startDate: a.startDate.toISOString(),
      endDate:   a.endDate.toISOString(),
    })),
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  } catch {
    // localStorage unavailable (private browsing quota, etc.) — fail silently
  }
}

/** Returns null if nothing is saved or the save can't be used. */
export function loadFromStorage(): { isDirty: boolean; activities: Activity[] } | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null

    const parsed = JSON.parse(raw) as PersistedData

    // Version check — attempt migration, fall back to null (fresh seed)
    let data = parsed
    if (data.schemaVersion !== SCHEMA_VERSION) {
      const migrated = migrate(data, data.schemaVersion)
      if (!migrated) return null
      data = migrated
    }

    const activities: Activity[] = data.activities.map(a => ({
      ...a,
      startDate: new Date(a.startDate),
      endDate:   new Date(a.endDate),
    }))

    return { isDirty: data.isDirty, activities }
  } catch {
    return null   // corrupt storage — start fresh
  }
}

/**
 * Derive the timeline's startDate (the date at x = 0) from persisted state.
 *
 * - Normally: yesterday, so today sits one dayWidth from the left edge.
 * - If the user owns the schedule (isDirty) but every activity has already
 *   ended, rewind startDate to 2 days before the earliest activity so the
 *   work is immediately visible instead of hidden off the left edge.
 */
export function deriveStartDate(activities: Activity[], isDirty: boolean): Date {
  const defaultStart = startOfDay(addDays(new Date(), -1))
  if (!isDirty || activities.length === 0) return defaultStart

  const today     = startOfDay(new Date())
  const allInPast = activities.every(a => startOfDay(a.endDate) < today)
  if (!allInPast) return defaultStart

  const earliest = activities.reduce<Date>(
    (min, a) => (a.startDate < min ? a.startDate : min),
    activities[0].startDate,
  )
  return startOfDay(addDays(earliest, -2))
}

/** Build a TimelineConfig, adjusting startDate for past-only schedules. */
export function buildConfig(
  activities: Activity[],
  isDirty: boolean,
  base: Omit<TimelineConfig, 'startDate'>,
): TimelineConfig {
  return { ...base, startDate: deriveStartDate(activities, isDirty) }
}
