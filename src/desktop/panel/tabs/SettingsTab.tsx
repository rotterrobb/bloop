import type { CatAction, ChaosIntensity, DesktopSettingsPatch, DesktopState } from '../../../types'
import { ACTION_LABELS, CHAOS_LABELS, MODE_ACTIONS } from '../panelConstants'

type SettingsTabProps = {
  state: DesktopState
  performAction(action: CatAction): Promise<void>
  updateSettings(patch: DesktopSettingsPatch): Promise<void>
}

export function SettingsTab({ state, performAction, updateSettings }: SettingsTabProps) {
  return (
    <div className="panel-stack">
      <label className="panel-toggle">
        <input
          checked={state.settings.pomodoro.enabled}
          onChange={(event) => void updateSettings({ pomodoro: { enabled: event.target.checked } })}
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
      <label className="panel-toggle">
        <input
          checked={state.settings.codex.enabled}
          onChange={(event) => void updateSettings({ codex: { enabled: event.target.checked } })}
          type="checkbox"
        />
        Codex vibe mode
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
  )
}
