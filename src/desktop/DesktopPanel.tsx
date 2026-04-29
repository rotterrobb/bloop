import { useEffect, useMemo, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import type {
  CatAction,
  CatMode,
  ChaosIntensity,
  DesktopSettingsPatch,
  DesktopState,
  DesktopStats,
} from '../types'
import { clampStat } from '../utils'

const PANEL_TABS = ['needs', 'pomodoro', 'stats', 'binds', 'settings'] as const
type PanelTab = (typeof PANEL_TABS)[number]

const TAB_LABELS: Record<PanelTab, string> = {
  needs: 'Потребности',
  pomodoro: 'Помодоро',
  binds: 'Бинды',
  settings: 'Настройки',
  stats: 'Стата',
}

const ACTION_LABELS: Record<CatAction, string> = {
  roam: 'Бродить',
  play: 'Играть',
  sleep: 'Спать',
  work: 'Работать',
  lounge: 'Лаундж',
  toggleDrag: 'Перетаскивание',
  showPanel: 'Показать панель',
  pet: 'Погладить',
  treat: 'Угощение',
  pomodoroStartPause: 'Помодоро старт/пауза',
  pomodoroSkip: 'Помодоро скип',
  pomodoroReset: 'Помодоро reset',
}

const MODE_ACTIONS: CatAction[] = ['roam', 'play', 'sleep', 'work', 'lounge']
const CARE_ACTIONS: CatAction[] = ['pet', 'treat', 'sleep', 'lounge']
const HEATMAP_DAYS = 28
const BINDABLE_ACTIONS: CatAction[] = [
  'roam',
  'play',
  'sleep',
  'work',
  'lounge',
  'toggleDrag',
  'showPanel',
  'pet',
  'treat',
  'pomodoroStartPause',
  'pomodoroSkip',
  'pomodoroReset',
]

const MODE_LABELS: Record<CatMode, string> = {
  roam: 'патруль',
  play: 'игра',
  sleep: 'сон',
  work: 'work',
  lounge: 'лаундж',
  annoy: 'безбашенный',
}

const CHAOS_LABELS: Record<ChaosIntensity, string> = {
  soft: 'мягкий вредина',
  playful: 'игровой хаос',
  feral: 'полный бедлам',
}

function getLocalDayKey(timestamp: number) {
  const date = new Date(timestamp)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function createDemoActiveDays(now: number) {
  const activeDays: Record<string, number> = {}

  for (let index = HEATMAP_DAYS - 1; index >= 0; index -= 1) {
    const timestamp = now - index * 24 * 60 * 60 * 1000
    const wave = Math.sin(index * 0.9) + Math.cos(index * 0.37)
    activeDays[getLocalDayKey(timestamp)] = Math.max(0, Math.round((wave + 1.8) * 42 * 60))
  }

  return activeDays
}

function createDemoState(): DesktopState {
  const now = Date.now()
  const activeDays = createDemoActiveDays(now)

  return {
    mode: 'roam',
    dragEnabled: false,
    chaosActive: false,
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

function formatTime(totalSeconds: number) {
  const minutes = Math.floor(Math.max(0, totalSeconds) / 60)
  const seconds = Math.max(0, totalSeconds) % 60
  return `${minutes}:${seconds.toString().padStart(2, '0')}`
}

function formatDuration(totalSeconds: number) {
  const safeSeconds = Math.max(0, Math.round(totalSeconds))
  const hours = Math.floor(safeSeconds / 3600)
  const minutes = Math.floor((safeSeconds % 3600) / 60)

  if (hours <= 0) return `${minutes} мин`
  if (hours < 24) return `${hours} ч ${minutes.toString().padStart(2, '0')} мин`

  const days = Math.floor(hours / 24)
  const restHours = hours % 24
  return `${days} д ${restHours} ч`
}

function formatDate(timestamp: number) {
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: 'short',
  }).format(timestamp)
}

function formatPhase(state: DesktopState) {
  if (state.pomodoro.phase === 'focus') return 'фокус'
  if (state.pomodoro.phase === 'break') return 'чилл'
  return state.settings.pomodoro.enabled ? 'готов' : 'выкл'
}

function needTone(value: number) {
  if (value <= 18) return 'danger'
  if (value <= 38) return 'warn'
  return 'good'
}

function getHeatmapDays(stats: DesktopStats) {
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

function mergeDemoSettings(state: DesktopState, patch: DesktopSettingsPatch): DesktopState {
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

function formatAccelerator(event: KeyboardEvent | ReactKeyboardEvent<HTMLElement>) {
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

function NeedMeter({ label, value }: { label: string; value: number }) {
  return (
    <div className={`panel-meter panel-meter-${needTone(value)}`}>
      <div className="panel-meter-label">
        <span>{label}</span>
        <strong>{Math.round(value)}%</strong>
      </div>
      <div className="panel-meter-track">
        <div style={{ width: `${value}%` }} />
      </div>
    </div>
  )
}

export function DesktopPanel() {
  const [state, setState] = useState<DesktopState>(() => createDemoState())
  const [activeTab, setActiveTab] = useState<PanelTab>('needs')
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

  return (
    <main className="panel-shell" data-testid="desktop-panel">
      <header className="panel-header">
        <div className="panel-mark" aria-hidden="true">
          <span />
        </div>
        <div>
          <h1>Котофалка</h1>
          <p>{state.chaosActive ? 'needs alarm!' : `режим: ${MODE_LABELS[state.mode]}`}</p>
        </div>
      </header>

      {state.chaosActive ? (
        <section className="panel-alert" aria-live="polite">
          <strong>Безбашенный mode</strong>
          <span>Минимум: {lowestNeedLabel}. Pet, Treat или Lounge спасут ситуацию.</span>
        </section>
      ) : null}

      <nav className="panel-tabs" aria-label="Разделы панели">
        {PANEL_TABS.map((tab) => (
          <button
            className={activeTab === tab ? 'panel-tab panel-tab-active' : 'panel-tab'}
            key={tab}
            onClick={() => setActiveTab(tab)}
            type="button"
          >
            {TAB_LABELS[tab]}
          </button>
        ))}
      </nav>

      <section className="panel-body">
        {activeTab === 'needs' ? (
          <div className="panel-stack">
            <NeedMeter label="Счастье" value={state.needs.happiness} />
            <NeedMeter label="Энергия" value={state.needs.energy} />
            <NeedMeter label="Сытость" value={state.needs.fullness} />

            <div className="panel-actions">
              {CARE_ACTIONS.map((action) => (
                <button key={action} onClick={() => void performAction(action)} type="button">
                  {ACTION_LABELS[action]}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {activeTab === 'pomodoro' ? (
          <div className="panel-stack">
            <div className="panel-timer">
              <span>{formatPhase(state)}</span>
              <strong>{formatTime(state.pomodoro.remainingSeconds)}</strong>
              <small>{state.pomodoro.running ? 'таймер тикает' : 'на паузе'}</small>
            </div>
            <div className="panel-actions">
              <button onClick={() => void performAction('pomodoroStartPause')} type="button">
                {state.pomodoro.running ? 'Пауза' : 'Старт'}
              </button>
              <button onClick={() => void performAction('pomodoroSkip')} type="button">
                Скип
              </button>
              <button onClick={() => void performAction('pomodoroReset')} type="button">
                Reset
              </button>
            </div>
            <div className="panel-field-grid">
              <label>
                Focus min
                <input
                  max={120}
                  min={1}
                  onChange={(event) =>
                    void updateSettings({
                      pomodoro: { focusMinutes: Number(event.target.value) },
                    })
                  }
                  type="number"
                  value={state.settings.pomodoro.focusMinutes}
                />
              </label>
              <label>
                Break min
                <input
                  max={60}
                  min={1}
                  onChange={(event) =>
                    void updateSettings({
                      pomodoro: { breakMinutes: Number(event.target.value) },
                    })
                  }
                  type="number"
                  value={state.settings.pomodoro.breakMinutes}
                />
              </label>
            </div>
          </div>
        ) : null}

        {activeTab === 'stats' ? (
          <div className="panel-stack">
            <div className="stats-grid">
              <div className="stats-card stats-card-wide">
                <span>С ним проработано</span>
                <strong>{formatDuration(state.stats.workSeconds)}</strong>
              </div>
              <div className="stats-card">
                <span>Всего запущен</span>
                <strong>{formatDuration(state.stats.totalRunSeconds)}</strong>
              </div>
              <div className="stats-card">
                <span>Эта сессия</span>
                <strong>{formatDuration(sessionSeconds)}</strong>
              </div>
              <div className="stats-card">
                <span>Запусков</span>
                <strong>{state.stats.launches}</strong>
              </div>
              <div className="stats-card">
                <span>С нами с</span>
                <strong>{firstLaunchLabel}</strong>
              </div>
            </div>

            <section className="stats-heatmap" aria-label="Активность по дням">
              <div className="stats-heading">
                <span>Хитмапа</span>
                <strong>28 дней</strong>
              </div>
              <div className="heatmap-grid">
                {heatmapDays.map((day) => (
                  <span
                    aria-label={`${day.label}: ${formatDuration(day.seconds)}`}
                    className="heatmap-cell"
                    data-level={day.intensity}
                    key={day.dayKey}
                    title={`${day.label}: ${formatDuration(day.seconds)}`}
                  />
                ))}
              </div>
              <div className="heatmap-legend" aria-hidden="true">
                <span>тише</span>
                {[0, 1, 2, 3, 4].map((level) => (
                  <i data-level={level} key={level} />
                ))}
                <span>мурчит</span>
              </div>
            </section>
          </div>
        ) : null}

        {activeTab === 'binds' ? (
          <div className="bind-list">
            {BINDABLE_ACTIONS.map((action) => (
              <div className="bind-row" key={action}>
                <span>{ACTION_LABELS[action]}</span>
                <button onClick={() => setCapturingAction(action)} type="button">
                  {capturingAction === action ? 'Жду клавиши...' : state.settings.keybindings[action]}
                </button>
              </div>
            ))}
          </div>
        ) : null}

        {activeTab === 'settings' ? (
          <div className="panel-stack">
            <label className="panel-toggle">
              <input
                checked={state.settings.pomodoro.enabled}
                onChange={(event) =>
                  void updateSettings({ pomodoro: { enabled: event.target.checked } })
                }
                type="checkbox"
              />
              Помодоро включён
            </label>
            <label className="panel-toggle">
              <input
                checked={state.settings.pomodoro.autoStart}
                onChange={(event) =>
                  void updateSettings({ pomodoro: { autoStart: event.target.checked } })
                }
                type="checkbox"
              />
              Work сам запускает таймер
            </label>
            <label className="panel-toggle">
              <input
                checked={state.settings.chaosEnabled}
                onChange={(event) => void updateSettings({ chaosEnabled: event.target.checked })}
                type="checkbox"
              />
              Chaos mode включён
            </label>
            <label className="panel-select">
              Интенсивность
              <select
                onChange={(event) =>
                  void updateSettings({ chaosIntensity: event.target.value as ChaosIntensity })
                }
                value={state.settings.chaosIntensity}
              >
                <option value="soft">{CHAOS_LABELS.soft}</option>
                <option value="playful">{CHAOS_LABELS.playful}</option>
                <option value="feral">{CHAOS_LABELS.feral}</option>
              </select>
            </label>
            <label className="panel-range">
              Скорость needs x{state.settings.needsDecayMultiplier.toFixed(2)}
              <input
                max={3}
                min={0.25}
                onChange={(event) =>
                  void updateSettings({ needsDecayMultiplier: Number(event.target.value) })
                }
                step={0.25}
                type="range"
                value={state.settings.needsDecayMultiplier}
              />
            </label>
            <div className="panel-actions">
              {MODE_ACTIONS.map((action) => (
                <button key={action} onClick={() => void performAction(action)} type="button">
                  {ACTION_LABELS[action]}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      <footer className="panel-footer">
        <span>{status}</span>
        <span>{hasDesktopApi ? 'desktop api' : 'browser demo'}</span>
      </footer>
    </main>
  )
}
