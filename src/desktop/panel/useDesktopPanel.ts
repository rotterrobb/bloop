import { useEffect, useMemo, useState } from 'react'
import type { CatAction, CatMode, DesktopSettingsPatch } from '../../types'
import { clampStat } from '../../utils'
import { ACTION_LABELS, MODE_ACTIONS } from './panelConstants'
import { createDemoState, mergeDemoSettings } from './demoState'
import { formatAccelerator, formatDate, getHeatmapDays, getLocalDayKey } from './panelFormatters'

export function useDesktopPanel() {
  const [state, setState] = useState(() => createDemoState())
  const [capturingAction, setCapturingAction] = useState<CatAction | null>(null)
  const [status, setStatus] = useState('панель готова')
  const [nowMs, setNowMs] = useState(0)
  const hasDesktopApi = Boolean(window.critterDesktop)

  useEffect(() => {
    if (!window.critterDesktop) return

    let mounted = true
    window.critterDesktop.getDesktopState().then((nextState) => {
      if (mounted) setState(nextState)
    })
    const removeStateListener = window.critterDesktop.onDesktopState(setState)
    const removeActionListener = window.critterDesktop.onDesktopAction((event) => {
      if (event.message) setStatus(event.message)
    })

    return () => {
      mounted = false
      removeStateListener()
      removeActionListener()
    }
  }, [])

  useEffect(() => {
    const updateNow = () => setNowMs(Date.now())
    updateNow()
    const interval = window.setInterval(updateNow, 1000)

    return () => window.clearInterval(interval)
  }, [])

  useEffect(() => {
    if (hasDesktopApi || !state.pomodoro.running || state.pomodoro.phase === 'idle') return

    const interval = window.setInterval(() => {
      setState((currentState) => {
        const remainingSeconds = Math.max(0, currentState.pomodoro.remainingSeconds - 1)

        return {
          ...currentState,
          pomodoro: {
            ...currentState.pomodoro,
            remainingSeconds,
            running: remainingSeconds > 0,
          },
        }
      })
    }, 1000)

    return () => window.clearInterval(interval)
  }, [hasDesktopApi, state.pomodoro.phase, state.pomodoro.running])

  useEffect(() => {
    if (hasDesktopApi) return

    const interval = window.setInterval(() => {
      const dayKey = getLocalDayKey(Date.now())

      setState((currentState) => ({
        ...currentState,
        stats: {
          ...currentState.stats,
          totalRunSeconds: currentState.stats.totalRunSeconds + 1,
          workSeconds:
            currentState.mode === 'work' ||
            (currentState.pomodoro.phase === 'focus' && currentState.pomodoro.running)
              ? currentState.stats.workSeconds + 1
              : currentState.stats.workSeconds,
          activeDays: {
            ...currentState.stats.activeDays,
            [dayKey]: (currentState.stats.activeDays[dayKey] ?? 0) + 1,
          },
        },
      }))
    }, 1000)

    return () => window.clearInterval(interval)
  }, [hasDesktopApi])

  useEffect(() => {
    if (!capturingAction) return

    const handleKeyDown = async (event: KeyboardEvent) => {
      event.preventDefault()
      event.stopPropagation()

      const accelerator = formatAccelerator(event)
      if (accelerator === 'cancel') {
        setCapturingAction(null)
        setStatus('бинд отменён')
        return
      }

      if (!accelerator) {
        setStatus('нужен модификатор: Ctrl/Alt/Shift')
        return
      }

      if (window.critterDesktop) {
        const result = await window.critterDesktop.captureShortcut(capturingAction, accelerator)
        if (result.ok) {
          setStatus(`${ACTION_LABELS[capturingAction]}: ${result.accelerator}`)
          setCapturingAction(null)
        } else {
          setStatus(result.error)
        }
        return
      }

      setState((currentState) =>
        mergeDemoSettings(currentState, {
          keybindings: { [capturingAction]: accelerator },
        }),
      )
      setStatus(`${ACTION_LABELS[capturingAction]}: ${accelerator}`)
      setCapturingAction(null)
    }

    window.addEventListener('keydown', handleKeyDown, { capture: true })
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true })
  }, [capturingAction])

  const lowestNeedLabel = useMemo(() => {
    const needs = [
      ['счастье', state.needs.happiness],
      ['энергия', state.needs.energy],
      ['сытость', state.needs.fullness],
    ] as const
    const lowest = needs.reduce((currentLowest, item) =>
      item[1] < currentLowest[1] ? item : currentLowest,
    )

    return `${lowest[0]} ${Math.round(lowest[1])}%`
  }, [state.needs.energy, state.needs.fullness, state.needs.happiness])

  const heatmapDays = useMemo(() => getHeatmapDays(state.stats), [state.stats])
  const sessionSeconds = Math.max(
    0,
    Math.round(
      ((nowMs || state.stats.currentRunStartedAt) - state.stats.currentRunStartedAt) / 1000,
    ),
  )
  const firstLaunchLabel = formatDate(state.stats.firstLaunchedAt)

  const performAction = async (action: CatAction) => {
    if (window.critterDesktop) {
      const result = await window.critterDesktop.performAction(action)
      if (!result.ok && result.reason === 'chaos') setStatus('сначала восполни needs!')
      return
    }

    setState((currentState) => {
      if (action === 'pet') {
        return {
          ...currentState,
          needs: {
            ...currentState.needs,
            happiness: clampStat(currentState.needs.happiness + 14),
            energy: clampStat(currentState.needs.energy + 2),
          },
        }
      }

      if (action === 'treat') {
        return {
          ...currentState,
          needs: {
            ...currentState.needs,
            fullness: clampStat(currentState.needs.fullness + 24),
            happiness: clampStat(currentState.needs.happiness + 7),
            energy: clampStat(currentState.needs.energy + 4),
          },
        }
      }

      if (MODE_ACTIONS.includes(action)) {
        return { ...currentState, mode: action as CatMode }
      }

      if (action === 'toggleDrag') {
        return { ...currentState, dragEnabled: !currentState.dragEnabled }
      }

      if (action === 'pomodoroStartPause') {
        const phase = currentState.pomodoro.phase === 'idle' ? 'focus' : currentState.pomodoro.phase
        const remainingSeconds =
          currentState.pomodoro.phase === 'idle'
            ? currentState.pomodoro.focusMinutes * 60
            : currentState.pomodoro.remainingSeconds

        return {
          ...currentState,
          mode: phase === 'focus' ? 'work' : 'lounge',
          pomodoro: {
            ...currentState.pomodoro,
            phase,
            remainingSeconds,
            running: !currentState.pomodoro.running,
          },
        }
      }

      if (action === 'pomodoroSkip') {
        const nextPhase = currentState.pomodoro.phase === 'break' ? 'focus' : 'break'

        return {
          ...currentState,
          mode: nextPhase === 'focus' ? 'work' : 'lounge',
          pomodoro: {
            ...currentState.pomodoro,
            phase: nextPhase,
            remainingSeconds:
              nextPhase === 'focus'
                ? currentState.pomodoro.focusMinutes * 60
                : currentState.pomodoro.breakMinutes * 60,
            running: true,
          },
        }
      }

      if (action === 'pomodoroReset') {
        return {
          ...currentState,
          pomodoro: {
            ...currentState.pomodoro,
            phase: 'idle',
            remainingSeconds: currentState.pomodoro.focusMinutes * 60,
            running: false,
          },
        }
      }

      return currentState
    })
  }

  const updateSettings = async (patch: DesktopSettingsPatch) => {
    if (window.critterDesktop) {
      setState(await window.critterDesktop.updateSettings(patch))
      return
    }

    setState((currentState) => mergeDemoSettings(currentState, patch))
  }

  return {
    capturingAction,
    firstLaunchLabel,
    hasDesktopApi,
    heatmapDays,
    lowestNeedLabel,
    performAction,
    sessionSeconds,
    setCapturingAction,
    state,
    status,
    updateSettings,
  }
}
