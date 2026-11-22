import type { AppConfig } from '../../config/schema'
import { MINUTE_MS, parseTimeOfDay } from '../../utils/time'

export type TimerStatus = 'idle' | 'scheduled' | 'running' | 'warning' | 'finished'

/** The end-of-time alert the timer is in. */
export interface TimerAlert {
  /** Threshold that was crossed, in minutes. */
  minutes: number
  /** 0 for the first (largest) threshold, 1 for the last (smallest): drives the color. */
  severity: number
}

export interface TimerState {
  status: TimerStatus
  remainingMs: number
  startsAt: Date | null
  endsAt: Date | null
  leaveAt: Date | null
  /** Set only when `status` is `warning`. */
  alert: TimerAlert | null
}

type TimerConfig = Pick<AppConfig, 'start' | 'duration' | 'minStay' | 'warning'>

const HALF_DAY_MS = 12 * 60 * MINUTE_MS

/** A start time far in the future means it began yesterday (exam crossing midnight). */
function resolveStart(start: string, now: Date): Date | null {
  const date = parseTimeOfDay(start, now)
  if (date && date.getTime() - now.getTime() > HALF_DAY_MS) date.setDate(date.getDate() - 1)
  return date
}

/**
 * Returns the threshold (in minutes) the remaining time has crossed, i.e. the
 * alert to show, or `null` when no alert is reached yet.
 * `warnings` comes straight from the config: any order, possibly duplicates or 0.
 */
export function findAlert(remainingMs: number, warnings: readonly number[]): number | null {
  // Every crossed threshold is a candidate; the smallest one is the most urgent.
  const crossed = warnings.filter((minutes) => minutes > 0 && remainingMs <= minutes * MINUTE_MS)
  return crossed.length > 0 ? Math.min(...crossed) : null
}

/** First threshold is orange (0), the last one red (1); a single threshold stays orange. */
function severityOf(minutes: number, warnings: readonly number[]): number {
  const levels = [...new Set(warnings)].filter((m) => m > 0).sort((a, b) => b - a)
  return levels.length > 1 ? levels.indexOf(minutes) / (levels.length - 1) : 0
}

/** Derives the timer state from the config alone, so every client agrees. */
export function computeTimer(config: TimerConfig, now: Date): TimerState {
  const durationMs = config.duration * MINUTE_MS
  const startsAt = resolveStart(config.start, now)
  const noDates = { startsAt: null, endsAt: null, leaveAt: null, alert: null }

  if (!startsAt) return { status: 'idle', remainingMs: durationMs, ...noDates }

  const endsAt = new Date(startsAt.getTime() + durationMs)
  const leaveAt = new Date(startsAt.getTime() + config.minStay * MINUTE_MS)
  const dates = { startsAt, endsAt, leaveAt }

  if (now < startsAt) return { status: 'scheduled', remainingMs: durationMs, ...dates, alert: null }

  const remainingMs = Math.max(0, endsAt.getTime() - now.getTime())
  if (remainingMs === 0) return { status: 'finished', remainingMs, ...dates, alert: null }

  const minutes = findAlert(remainingMs, config.warning)
  if (minutes === null) return { status: 'running', remainingMs, ...dates, alert: null }

  const alert = { minutes, severity: severityOf(minutes, config.warning) }
  return { status: 'warning', remainingMs, ...dates, alert }
}
