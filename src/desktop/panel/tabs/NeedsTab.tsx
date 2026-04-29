import type { CatAction, NeedsState } from '../../../types'
import { NeedMeter } from '../NeedMeter'
import { ACTION_LABELS, CARE_ACTIONS } from '../panelConstants'

type NeedsTabProps = {
  needs: NeedsState
  performAction(action: CatAction): Promise<void>
}

export function NeedsTab({ needs, performAction }: NeedsTabProps) {
  return (
    <div className="panel-stack">
      <NeedMeter label="Счастье" value={needs.happiness} />
      <NeedMeter label="Энергия" value={needs.energy} />
      <NeedMeter label="Сытость" value={needs.fullness} />

      <div className="panel-actions">
        {CARE_ACTIONS.map((action) => (
          <button key={action} onClick={() => void performAction(action)} type="button">
            {ACTION_LABELS[action]}
          </button>
        ))}
      </div>
    </div>
  )
}
