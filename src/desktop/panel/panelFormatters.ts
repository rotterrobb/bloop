import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import type { DesktopState, DesktopStats } from '../../types'
import { HEATMAP_DAYS } from './panelConstants'

export function getLocalDayKey(timestamp: number) {
  const date = new Date(timestamp)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function formatTime(totalSeconds: number) {
  const minutes = Math.floor(Math.max(0, totalSeconds) / 60)
  const seconds = Math.max(0, totalSeconds) % 60
  return `${minutes}:${seconds.toString().padStart(2, '0')}`
}

export function formatDuration(totalSeconds: number) {
  const safeSeconds = Math.max(0, Math.round(totalSeconds))
  const hours = Math.floor(safeSeconds / 3600)
  const minutes = Math.floor((safeSeconds % 3600) / 60)

  if (hours <= 0) return `${minutes} мин`
  if (hours < 24) return `${hours} ч ${minutes.toString().padStart(2, '0')} мин`

  const days = Math.floor(hours / 24)
  const restHours = hours % 24
  return `${days} д ${restHours} ч`
}

export function formatDate(timestamp: number) {
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: 'short',
  }).format(timestamp)
}

export function formatPhase(state: DesktopState) {
  if (state.pomodoro.phase === 'focus') return 'фокус'
  if (state.pomodoro.phase === 'break') return 'чилл'
  return state.settings.pomodoro.enabled ? 'готов' : 'выкл'
}

export function needTone(value: number) {
  if (value <= 18) return 'danger'
  if (value <= 38) return 'warn'
  return 'good'
}

export function getHeatmapDays(stats: DesktopStats) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const days = Array.from({ length: HEATMAP_DAYS }, (_, index) => {
    const timestamp = today.getTime() - (HEATMAP_DAYS - 1 - index) * 24 * 60 * 60 * 1000
    const dayKey = getLocalDayKey(timestamp)

    return {
      dayKey,
      label: formatDate(timestamp),
      seconds: stats.activeDays[dayKey] ?? 0,
    }
  })
  const maxSeconds = Math.max(1, ...days.map((day) => day.seconds))

  return days.map((day) => ({
    ...day,
    intensity: day.seconds <= 0 ? 0 : Math.max(1, Math.ceil((day.seconds / maxSeconds) * 4)),
  }))
}

export function formatAccelerator(event: KeyboardEvent | ReactKeyboardEvent<HTMLElement>) {
  if (event.key === 'Escape') return 'cancel'

  const keyMap: Record<string, string> = {
    ' ': 'Space',
    ArrowUp: 'Up',
    ArrowRight: 'Right',
    ArrowDown: 'Down',
    ArrowLeft: 'Left',
    Delete: 'Delete',
    Backspace: 'Backspace',
    Enter: 'Enter',
    Tab: 'Tab',
  }
  const modifierKeys = new Set(['Control', 'Shift', 'Alt', 'Meta'])

  if (modifierKeys.has(event.key)) return null

  const parts: string[] = []
  if (event.ctrlKey || event.metaKey) parts.push('CommandOrControl')
  if (event.altKey) parts.push('Alt')
  if (event.shiftKey) parts.push('Shift')

  const key = keyMap[event.key] ?? event.key.toUpperCase()
  if (!parts.length) return null

  return [...parts, key].join('+')
}
