import type { DesktopSettingsPatch, DesktopState } from '../../types'
import { HEATMAP_DAYS } from './panelConstants'
import { getLocalDayKey } from './panelFormatters'

function createDemoActiveDays(now: number) {
  const activeDays: Record<string, number> = {}

  for (let index = HEATMAP_DAYS - 1; index >= 0; index -= 1) {
    const timestamp = now - index * 24 * 60 * 60 * 1000
    const wave = Math.sin(index * 0.9) + Math.cos(index * 0.37)
    activeDays[getLocalDayKey(timestamp)] = Math.max(0, Math.round((wave + 1.8) * 42 * 60))
  }

  return activeDays
}

export function createDemoState(): DesktopState {
  const now = Date.now()
  const activeDays = createDemoActiveDays(now)

  return {
    mode: 'roam',
    dragEnabled: false,
    chaosActive: false,
    position: {
      x: 120,
      y: 180,
    },
    needs: {
      happiness: 72,
      energy: 64,
      fullness: 58,
      updatedAt: now,
    },
    pomodoro: {
      phase: 'idle',
      remainingSeconds: 25 * 60,
      focusMinutes: 25,
      breakMinutes: 5,
      running: false,
      cyclesCompleted: 0,
    },
    stats: {
      firstLaunchedAt: now - 12 * 24 * 60 * 60 * 1000,
      currentRunStartedAt: now - 38 * 60 * 1000,
      launches: 17,
      totalRunSeconds: 38 * 60 + Object.values(activeDays).reduce((sum, seconds) => sum + seconds, 0),
      workSeconds: 7 * 60 * 60 + 42 * 60,
      activeDays,
    },
    settings: {
      keybindings: {
        roam: 'CommandOrControl+Alt+1',
        play: 'CommandOrControl+Alt+2',
        sleep: 'CommandOrControl+Alt+3',
        work: 'CommandOrControl+Alt+4',
        lounge: 'CommandOrControl+Alt+5',
        toggleDrag: 'CommandOrControl+Alt+D',
        showPanel: 'CommandOrControl+Alt+C',
        pet: 'CommandOrControl+Alt+P',
        treat: 'CommandOrControl+Alt+T',
        pomodoroStartPause: 'CommandOrControl+Alt+F',
        pomodoroSkip: 'CommandOrControl+Alt+Right',
        pomodoroReset: 'CommandOrControl+Alt+Backspace',
      },
      needsDecayMultiplier: 1,
      chaosEnabled: true,
      chaosIntensity: 'playful',
      pomodoro: {
        enabled: true,
        autoStart: true,
        focusMinutes: 25,
        breakMinutes: 5,
      },
    },
  }
}

export function mergeDemoSettings(state: DesktopState, patch: DesktopSettingsPatch): DesktopState {
  const next: DesktopState = {
    ...state,
    settings: {
      ...state.settings,
      ...patch,
      keybindings: {
        ...state.settings.keybindings,
        ...(patch.keybindings ?? {}),
      },
      pomodoro: {
        ...state.settings.pomodoro,
        ...(patch.pomodoro ?? {}),
      },
    },
  }

  next.pomodoro = {
    ...next.pomodoro,
    focusMinutes: next.settings.pomodoro.focusMinutes,
    breakMinutes: next.settings.pomodoro.breakMinutes,
  }

  if (next.pomodoro.phase === 'idle') {
    next.pomodoro.remainingSeconds = next.pomodoro.focusMinutes * 60
  }

  return next
}
