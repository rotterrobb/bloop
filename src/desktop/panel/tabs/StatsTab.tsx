import type { DesktopState } from '../../../types'
import { formatDuration } from '../panelFormatters'

type HeatmapDay = {
  dayKey: string
  label: string
  seconds: number
  intensity: number
}

type StatsTabProps = {
  firstLaunchLabel: string
  heatmapDays: HeatmapDay[]
  sessionSeconds: number
  state: DesktopState
}

export function StatsTab({ firstLaunchLabel, heatmapDays, sessionSeconds, state }: StatsTabProps) {
  return (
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
  )
}
