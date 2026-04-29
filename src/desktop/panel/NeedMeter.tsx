import { needTone } from './panelFormatters'

type NeedMeterProps = {
  label: string
  value: number
}

export function NeedMeter({ label, value }: NeedMeterProps) {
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
