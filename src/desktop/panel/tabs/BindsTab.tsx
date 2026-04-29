import type { CatAction, DesktopState } from '../../../types'
import { ACTION_LABELS, BINDABLE_ACTIONS } from '../panelConstants'

type BindsTabProps = {
  capturingAction: CatAction | null
  setCapturingAction(action: CatAction): void
  state: DesktopState
}

export function BindsTab({ capturingAction, setCapturingAction, state }: BindsTabProps) {
  return (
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
  )
}
