import type { CatAction, DesktopSettingsPatch, DesktopState } from '../../../types'
import { formatPhase, formatTime } from '../panelFormatters'

type PomodoroTabProps = {
  state: DesktopState
  performAction(action: CatAction): Promise<void>
  updateSettings(patch: DesktopSettingsPatch): Promise<void>
}

export function PomodoroTab({ state, performAction, updateSettings }: PomodoroTabProps) {
  return (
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
  )
}
